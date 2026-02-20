// programs/simpredict/src/instructions/buy_shares.rs

use anchor_lang::prelude::*;
use anchor_lang::system_program;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::{SharesBought, CircuitBreakerTriggered};
use crate::constants::*;
use crate::math::lmsr::*;
use crate::math::fixed_point::*;

#[derive(Accounts)]
pub struct BuyShares<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = !protocol.is_paused @ SimPredictError::ProtocolPaused,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        mut,
        constraint = market.is_active() @ SimPredictError::MarketPaused,
        constraint = !market.is_resolved() @ SimPredictError::MarketAlreadyResolved,
    )]
    pub market: Account<'info, Market>,

    #[account(
        init_if_needed,
        payer = buyer,
        space = Position::LEN,
        seeds = [POSITION_SEED, market.key().as_ref(), buyer.key().as_ref()],
        bump,
    )]
    pub position: Account<'info, Position>,

    /// CHECK: Vault for this market (validated by market.vault field)
    #[account(
        mut,
        seeds = [MARKET_VAULT_SEED, market.key().as_ref()],
        bump,
        constraint = market_vault.key() == market.vault @ SimPredictError::InvalidVault,
    )]
    pub market_vault: SystemAccount<'info>,

    /// CHECK: Protocol fee vault
    #[account(
        mut,
        seeds = [FEE_VAULT_SEED],
        bump,
        constraint = fee_vault.key() == protocol.fee_vault @ SimPredictError::InvalidVault,
    )]
    pub fee_vault: SystemAccount<'info>,

    #[account(mut)]
    pub buyer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct BuySharesParams {
    /// 0 = YES, 1 = NO
    pub outcome: u8,
    /// Number of shares to buy (in lamport-shares)
    pub shares_amount: u64,
    /// Maximum cost willing to pay (slippage protection), in lamports
    pub max_cost: u64,
}

pub fn buy_shares(
    ctx: Context<BuyShares>,
    params: BuySharesParams,
) -> Result<()> {
    let clock = Clock::get()?;

    // --- Validations ---
    require!(
        params.outcome == OUTCOME_YES || params.outcome == OUTCOME_NO,
        SimPredictError::InvalidOutcome
    );
    require!(
        params.shares_amount >= MIN_TRADE_AMOUNT,
        SimPredictError::TradeBelowMinimum
    );
    require!(
        params.shares_amount <= MAX_TRADE_AMOUNT,
        SimPredictError::TradeAboveMaximum
    );

    // Market must not be expired
    require!(
        !ctx.accounts.market.is_expired(clock.unix_timestamp),
        SimPredictError::MarketExpired
    );

    let market = &ctx.accounts.market;
    let q_yes = market.q[OUTCOME_YES as usize];
    let q_no = market.q[OUTCOME_NO as usize];
    let b = market.lmsr_b;

    // --- Compute LMSR cost ---
    let raw_cost_fp = lmsr_buy_cost(q_yes, q_no, b, params.outcome, params.shares_amount)?;
    let raw_cost = to_u64_floor(raw_cost_fp);

    require!(raw_cost > 0, SimPredictError::ZeroCostTrade);

    // --- Compute fees ---
    let total_fee_bps = market.total_fee_bps() as u64;
    let fee_amount = raw_cost
        .checked_mul(total_fee_bps)
        .ok_or(SimPredictError::MathOverflow)?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(SimPredictError::DivisionByZero)?;

    let protocol_fee = raw_cost
        .checked_mul(market.protocol_fee_bps as u64)
        .ok_or(SimPredictError::MathOverflow)?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(SimPredictError::DivisionByZero)?;

    let creator_fee = fee_amount.saturating_sub(protocol_fee);

    let total_cost = raw_cost
        .checked_add(fee_amount)
        .ok_or(SimPredictError::MathOverflow)?;

    // --- Slippage check ---
    require!(
        total_cost <= params.max_cost,
        SimPredictError::SlippageExceeded
    );

    // --- Compute new YES price for circuit breaker ---
    let new_q_yes = if params.outcome == OUTCOME_YES {
        q_yes.checked_add(params.shares_amount).ok_or(SimPredictError::MathOverflow)?
    } else {
        q_yes
    };
    let new_q_no = if params.outcome == OUTCOME_NO {
        q_no.checked_add(params.shares_amount).ok_or(SimPredictError::MathOverflow)?
    } else {
        q_no
    };

    let new_yes_price_fp = lmsr_yes_price(new_q_yes, new_q_no, b)?;
    let new_yes_price = fp_to_price_units(new_yes_price_fp);

    // Circuit breaker check (skip if first trade, i.e., last_yes_price is initial)
    let last_price = ctx.accounts.market.last_yes_price;
    let breaker_result = check_circuit_breaker(last_price, new_yes_price_fp);

    if breaker_result.is_err() {
        emit!(CircuitBreakerTriggered {
            market: ctx.accounts.market.key(),
            trader: ctx.accounts.buyer.key(),
            outcome: params.outcome,
            price_before: last_price,
            price_after_calc: new_yes_price,
            timestamp: clock.unix_timestamp,
        });
        return Err(SimPredictError::CircuitBreakerTriggered.into());
    }

    // --- Transfer SOL from buyer ---
    // Main cost (raw_cost + creator_fee) goes to market vault
    let to_vault = raw_cost
        .checked_add(creator_fee)
        .ok_or(SimPredictError::MathOverflow)?;

    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.buyer.to_account_info(),
                to: ctx.accounts.market_vault.to_account_info(),
            },
        ),
        to_vault,
    )?;

    // Protocol fee goes directly to fee vault
    if protocol_fee > 0 {
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.buyer.to_account_info(),
                    to: ctx.accounts.fee_vault.to_account_info(),
                },
            ),
            protocol_fee,
        )?;
    }

    // --- Update market state ---
    let market = &mut ctx.accounts.market;
    market.q[params.outcome as usize] = market.q[params.outcome as usize]
        .checked_add(params.shares_amount)
        .ok_or(SimPredictError::MathOverflow)?;

    market.total_collateral = market.total_collateral
        .checked_add(to_vault)
        .ok_or(SimPredictError::MathOverflow)?;

    market.accumulated_fees = market.accumulated_fees
        .checked_add(creator_fee)
        .ok_or(SimPredictError::MathOverflow)?;

    market.total_volume = market.total_volume
        .checked_add(total_cost)
        .ok_or(SimPredictError::MathOverflow)?;

    market.trade_count = market.trade_count
        .checked_add(1)
        .ok_or(SimPredictError::MathOverflow)?;

    market.last_yes_price = new_yes_price;
    market.last_trade_ts = clock.unix_timestamp;

    // --- Update position ---
    let position = &mut ctx.accounts.position;
    if position.market == Pubkey::default() {
        // First time init
        position.market = ctx.accounts.market.key();
        position.user = ctx.accounts.buyer.key();
        position.shares = [0u64; NUM_OUTCOMES];
        position.total_cost = [0u64; NUM_OUTCOMES];
        position.trade_count = 0;
        position.redeemed = false;
        position.first_trade_ts = clock.unix_timestamp;
        position.bump = ctx.bumps.position;
        position._reserved = [0u8; 32];
    }

    position.shares[params.outcome as usize] = position.shares[params.outcome as usize]
        .checked_add(params.shares_amount)
        .ok_or(SimPredictError::MathOverflow)?;

    position.total_cost[params.outcome as usize] = position.total_cost[params.outcome as usize]
        .checked_add(total_cost)
        .ok_or(SimPredictError::MathOverflow)?;

    position.trade_count = position.trade_count
        .checked_add(1)
        .ok_or(SimPredictError::MathOverflow)?;

    position.last_trade_ts = clock.unix_timestamp;

    // --- Update protocol stats ---
    // (done via separate collect_fees ix for gas efficiency)

    // Compute final prices for event
    let no_price_fp = ONE.checked_sub(new_yes_price_fp)
        .ok_or(SimPredictError::MathUnderflow)?;
    let no_price = fp_to_price_units(no_price_fp);

    emit!(SharesBought {
        market: ctx.accounts.market.key(),
        buyer: ctx.accounts.buyer.key(),
        outcome: params.outcome,
        shares_amount: params.shares_amount,
        cost_lamports: total_cost,
        fee_lamports: fee_amount,
        yes_price_after: new_yes_price,
        no_price_after: no_price,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Bought {} {} shares for {} lamports (fee={}), yes_price={}",
        params.shares_amount,
        if params.outcome == 0 { "YES" } else { "NO" },
        total_cost,
        fee_amount,
        new_yes_price
    );

    Ok(())
}
