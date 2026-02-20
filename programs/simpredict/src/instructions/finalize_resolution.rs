// programs/simpredict/src/instructions/finalize_resolution.rs

use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::MarketResolvedMultisig;
use crate::constants::*;

#[derive(Accounts)]
pub struct FinalizeResolution<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = !protocol.is_paused @ SimPredictError::ProtocolPaused,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        mut,
        constraint = !market.is_resolved() @ SimPredictError::MarketAlreadyResolved,
        constraint = market.resolution_type == ResolutionType::Multisig
            @ SimPredictError::InvalidMultisigSigner,
    )]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        constraint = proposal.market == market.key() @ SimPredictError::ProposalMarketMismatch,
        constraint = !proposal.finalized @ SimPredictError::MarketAlreadyResolved,
    )]
    pub proposal: Account<'info, ResolutionProposal>,

    /// Permissionless: anyone can finalize after dispute window
    pub finalizer: Signer<'info>,
}

pub fn finalize_resolution(ctx: Context<FinalizeResolution>) -> Result<()> {
    let clock = Clock::get()?;

    let proposal = &ctx.accounts.proposal;

    // Dispute window must have elapsed
    require!(
        proposal.dispute_window_elapsed(clock.unix_timestamp),
        SimPredictError::DisputeWindowActive
    );

    // Must have reached threshold
    require!(
        proposal.has_reached_threshold(),
        SimPredictError::InsufficientApprovals
    );

    let winning_outcome = proposal.proposed_outcome;
    let approval_count = proposal.approval_count;

    // --- Resolve market ---
    let market = &mut ctx.accounts.market;
    market.status = MarketStatus::Resolved;
    market.winning_outcome = winning_outcome;
    market.resolved_ts = clock.unix_timestamp;
    market.active_proposal = None;

    // --- Mark proposal as finalized ---
    let proposal = &mut ctx.accounts.proposal;
    proposal.finalized = true;

    emit!(MarketResolvedMultisig {
        market: market.key(),
        proposal: proposal.key(),
        winning_outcome,
        approval_count,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Market {} resolved via multisig: winner={}, approvals={}",
        market.market_id,
        if winning_outcome == 0 { "YES" } else { "NO" },
        approval_count
    );

    Ok(())
}
