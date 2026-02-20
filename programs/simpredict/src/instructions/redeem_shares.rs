// programs/simpredict/src/instructions/redeem_shares.rs

use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::SharesRedeemed;
use crate::constants::*;

#[derive(Accounts)]
pub struct RedeemShares<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        constraint = market.is_resolved() @ SimPredictError::MarketNotResolved,
    )]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        seeds = [POSITION_SEED, market.key().as_ref(), redeemer.key().as_ref()],
        bump = position.bump,
        constraint = position.market == market.key() @ SimPredictError::InvalidPDA,
        constraint = position.user == redeemer.key() @ SimPredictError::UnauthorizedAuthority,
        constraint = !position.redeemed @ SimPredictError::NothingToRedeem,
    )]
    pub position: Account<'info, Position>,

    /// CHECK: Market vault - validated by market.vault
    #[account(
        mut,
        seeds = [MARKET_VAULT_SEED, market.key().as_ref()],
        bump,
        constraint = market_vault.key() == market.vault @ SimPredictError::InvalidVault,
    )]
    pub market_vault: SystemAccount<'info>,

    #[account(mut)]
    pub redeemer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn redeem_shares(ctx: Context<RedeemShares>) -> Result<()> {
    let clock = Clock::get()?;

    let market = &ctx.accounts.market;
    let position = &ctx.accounts.position;
    let winning_outcome = market.winning_outcome;

    // Validate winning outcome is set
    require!(
        winning_outcome == OUTCOME_YES || winning_outcome == OUTCOME_NO,
        SimPredictError::MarketNotResolved
    );

    let winning_shares = position.shares[winning_outcome as usize];

    require!(winning_shares > 0, SimPredictError::NothingToRedeem);

    // --- Compute payout ---
    // In LMSR, the payout per winning share is:
    // total_collateral / total_winning_shares
    //
    // total_winning_shares = market.q[winning_outcome]
    // But market.q might have changed; we use the locked collateral

    let total_collateral = market.total_collateral;
    let total_winning_q = market.q[winning_outcome as usize];

    require!(total_winning_q > 0, SimPredictError::DivisionByZero);

    // payout = winning_shares * total_collateral / total_winning_q
    let payout = (winning_shares as u128)
        .checked_mul(total_collateral as u128)
        .ok_or(SimPredictError::MathOverflow)?
        .checked_div(total_winning_q as u128)
        .ok_or(SimPredictError::DivisionByZero)?;

    let payout_lamports = payout as u64;
    require!(payout_lamports > 0, SimPredictError::NothingToRedeem);

    // --- Mark position as redeemed ---
    let position = &mut ctx.accounts.position;
    position.redeemed = true;

    // --- Transfer SOL from market vault to redeemer ---
    // Must use PDA signer
    let market_key = ctx.accounts.market.key();
    let vault_bump = ctx.bumps.market_vault;
    let vault_seeds = &[
        MARKET_VAULT_SEED,
        market_key.as_ref(),
        &[vault_bump],
    ];

    // Transfer via system program with PDA as signer
    // We use invoke_signed on raw account_infos
    let ix = anchor_lang::solana_program::system_instruction::transfer(
        &ctx.accounts.market_vault.key(),
        &ctx.accounts.redeemer.key(),
        payout_lamports,
    );

    anchor_lang::solana_program::program::invoke_signed(
        &ix,
        &[
            ctx.accounts.market_vault.to_account_info(),
            ctx.accounts.redeemer.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
        ],
        &[vault_seeds],
    )?;

    emit!(SharesRedeemed {
        market: market.key(),
        redeemer: ctx.accounts.redeemer.key(),
        outcome: winning_outcome,
        shares_amount: winning_shares,
        payout_lamports,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Redeemed {} winning shares for {} lamports",
        winning_shares,
        payout_lamports
    );

    Ok(())
}
