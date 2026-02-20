// programs/simpredict/src/instructions/resolve_oracle.rs

use anchor_lang::prelude::*;
use pyth_solana_receiver_sdk::price_update::{PriceUpdateV2, VerificationLevel};
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::MarketResolvedOracle;
use crate::constants::*;

#[derive(Accounts)]
pub struct ResolveOracle<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = !protocol.is_paused @ SimPredictError::ProtocolPaused,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        mut,
        constraint = market.is_active() || market.status == MarketStatus::Paused
            @ SimPredictError::MarketAlreadyResolved,
        constraint = market.resolution_type == ResolutionType::OraclePrice
            @ SimPredictError::OracleFeedMismatch,
    )]
    pub market: Account<'info, Market>,

    /// Pyth price update account (PushOracle or PullOracle)
    pub price_update: Account<'info, PriceUpdateV2>,

    /// Anyone can call this (permissionless resolution)
    pub resolver: Signer<'info>,
}

pub fn resolve_oracle(ctx: Context<ResolveOracle>) -> Result<()> {
    let clock = Clock::get()?;

    // Market must have expired
    require!(
        ctx.accounts.market.is_expired(clock.unix_timestamp),
        SimPredictError::MarketNotExpired
    );

    let market = &mut ctx.accounts.market;

    // --- Validate oracle feed matches market ---
    require!(
        ctx.accounts.price_update.key() == market.oracle_feed,
        SimPredictError::OracleFeedMismatch
    );

    // --- Get Pyth price ---
    // Use a fixed feed_id verification (in production, store feed_id in market)
    // Here we trust that oracle_feed account is correct as validated above
    let price_data = ctx.accounts.price_update.get_price_no_older_than(
        &clock,
        ORACLE_STALENESS_THRESHOLD as u64,
        // In a real deployment, the feed_id would be stored in market and verified here
        // For now we accept any feed on the validated account
        &[0u8; 32], // feed_id placeholder - replace with actual stored feed_id
    );

    let price_data = match price_data {
        Ok(p) => p,
        Err(_) => {
            return Err(SimPredictError::OracleStale.into());
        }
    };

    // Validate price is positive
    require!(
        price_data.price > 0,
        SimPredictError::OracleInvalidPrice
    );

    // Validate confidence interval: conf/price <= ORACLE_CONFIDENCE_MAX_BPS/10000
    let price_abs = price_data.price.unsigned_abs();
    let conf_ratio = (price_data.conf as u64)
        .checked_mul(10_000)
        .ok_or(SimPredictError::MathOverflow)?
        .checked_div(price_abs)
        .ok_or(SimPredictError::DivisionByZero)?;

    require!(
        conf_ratio <= ORACLE_CONFIDENCE_MAX_BPS,
        SimPredictError::OracleConfidenceTooWide
    );

    // --- Determine winner based on price condition ---
    let oracle_price = price_data.price;
    let strike = market.strike_price;

    let yes_wins = match market.price_comparison {
        PriceComparison::GreaterThanOrEqual => oracle_price >= strike,
        PriceComparison::LessThanOrEqual => oracle_price <= strike,
    };

    let winning_outcome = if yes_wins { OUTCOME_YES } else { OUTCOME_NO };

    // --- Update market state ---
    market.status = MarketStatus::Resolved;
    market.winning_outcome = winning_outcome;
    market.resolved_ts = clock.unix_timestamp;
    market.resolved_price = oracle_price;

    emit!(MarketResolvedOracle {
        market: market.key(),
        resolver: ctx.accounts.resolver.key(),
        winning_outcome,
        oracle_price,
        strike_price: strike,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Market {} resolved via oracle: oracle_price={}, strike={}, winner={}",
        market.market_id,
        oracle_price,
        strike,
        if winning_outcome == 0 { "YES" } else { "NO" }
    );

    Ok(())
}
