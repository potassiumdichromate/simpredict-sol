// programs/simpredict/src/instructions/propose_resolution.rs

use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::{ResolutionProposed, ResolutionApproved};
use crate::constants::*;

#[derive(Accounts)]
#[instruction(proposed_outcome: u8, nonce: u64)]
pub struct ProposeResolution<'info> {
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
        init,
        payer = proposer,
        space = ResolutionProposal::LEN,
        seeds = [PROPOSAL_SEED, market.key().as_ref(), &nonce.to_le_bytes()],
        bump,
    )]
    pub proposal: Account<'info, ResolutionProposal>,

    #[account(mut)]
    pub proposer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn propose_resolution(
    ctx: Context<ProposeResolution>,
    proposed_outcome: u8,
    nonce: u64,
) -> Result<()> {
    let clock = Clock::get()?;

    // Validate outcome
    require!(
        proposed_outcome == OUTCOME_YES || proposed_outcome == OUTCOME_NO,
        SimPredictError::InvalidOutcome
    );

    // Market must have expired (can only resolve after expiry)
    require!(
        ctx.accounts.market.is_expired(clock.unix_timestamp),
        SimPredictError::ResolutionBeforeExpiry
    );

    // Proposer must be a valid multisig member of the market
    let market = &ctx.accounts.market;
    let proposer_key = ctx.accounts.proposer.key();

    let is_member = market.multisig_members[..market.multisig_count as usize]
        .iter()
        .any(|m| m == &proposer_key);

    require!(is_member, SimPredictError::InvalidMultisigSigner);

    // Initialize proposal
    let proposal = &mut ctx.accounts.proposal;
    let dispute_end = clock.unix_timestamp
        .checked_add(DISPUTE_WINDOW_SECS)
        .ok_or(SimPredictError::MathOverflow)?;

    proposal.market = market.key();
    proposal.proposer = proposer_key;
    proposal.proposed_outcome = proposed_outcome;
    proposal.approvals = [Pubkey::default(); MAX_MULTISIG_SIGNERS];
    proposal.approval_count = 0;
    proposal.threshold = market.multisig_threshold;
    proposal.finalized = false;
    proposal.created_ts = clock.unix_timestamp;
    proposal.dispute_window_end_ts = dispute_end;
    proposal.nonce = nonce;
    proposal.bump = ctx.bumps.proposal;
    proposal._reserved = [0u8; 32];

    // Auto-approve from proposer
    proposal.approvals[0] = proposer_key;
    proposal.approval_count = 1;

    // Update market to point to active proposal
    let market = &mut ctx.accounts.market;
    market.active_proposal = Some(ctx.accounts.proposal.key());

    emit!(ResolutionProposed {
        proposal: ctx.accounts.proposal.key(),
        market: market.key(),
        proposer: proposer_key,
        proposed_outcome,
        timestamp: clock.unix_timestamp,
    });

    emit!(ResolutionApproved {
        proposal: ctx.accounts.proposal.key(),
        market: market.key(),
        approver: proposer_key,
        approval_count: 1,
        threshold: market.multisig_threshold,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Resolution proposed: market={}, outcome={}, proposer={}, threshold={}/{}",
        market.key(),
        if proposed_outcome == 0 { "YES" } else { "NO" },
        proposer_key,
        1,
        market.multisig_threshold
    );

    Ok(())
}

// --- Approve Resolution ---
#[derive(Accounts)]
pub struct ApproveResolution<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        constraint = !market.is_resolved() @ SimPredictError::MarketAlreadyResolved,
    )]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        constraint = proposal.market == market.key() @ SimPredictError::ProposalMarketMismatch,
        constraint = !proposal.finalized @ SimPredictError::MarketAlreadyResolved,
    )]
    pub proposal: Account<'info, ResolutionProposal>,

    pub approver: Signer<'info>,
}

pub fn approve_resolution(ctx: Context<ApproveResolution>) -> Result<()> {
    let clock = Clock::get()?;

    // Approver must be a valid multisig member
    let market = &ctx.accounts.market;
    let approver_key = ctx.accounts.approver.key();

    let is_member = market.multisig_members[..market.multisig_count as usize]
        .iter()
        .any(|m| m == &approver_key);

    require!(is_member, SimPredictError::InvalidMultisigSigner);

    // Check not already approved
    let proposal = &mut ctx.accounts.proposal;
    require!(
        !proposal.has_approved(&approver_key),
        SimPredictError::AlreadyApproved
    );

    // Dispute window must still be active for new approvals
    require!(
        !proposal.dispute_window_elapsed(clock.unix_timestamp),
        SimPredictError::DisputeWindowElapsed
    );

    // Add approval
    let idx = proposal.approval_count as usize;
    require!(idx < MAX_MULTISIG_SIGNERS, SimPredictError::MathOverflow);
    proposal.approvals[idx] = approver_key;
    proposal.approval_count = proposal.approval_count
        .checked_add(1)
        .ok_or(SimPredictError::MathOverflow)?;

    emit!(ResolutionApproved {
        proposal: proposal.key(),
        market: market.key(),
        approver: approver_key,
        approval_count: proposal.approval_count,
        threshold: proposal.threshold,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Resolution approved: {}/{} approvals",
        proposal.approval_count,
        proposal.threshold
    );

    Ok(())
}
