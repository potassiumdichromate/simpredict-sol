// programs/simpredict/src/state/proposal.rs

use anchor_lang::prelude::*;
use crate::constants::MAX_MULTISIG_SIGNERS;

/// Multisig resolution proposal
/// PDA: ["proposal", market, proposal_nonce]
#[account]
#[derive(Debug)]
pub struct ResolutionProposal {
    /// Market being resolved
    pub market: Pubkey,

    /// Who proposed this resolution
    pub proposer: Pubkey,

    /// The proposed winning outcome (0=YES, 1=NO)
    pub proposed_outcome: u8,

    /// List of multisig members who have approved
    pub approvals: [Pubkey; MAX_MULTISIG_SIGNERS],

    /// Number of approvals received
    pub approval_count: u8,

    /// Required threshold to finalize
    pub threshold: u8,

    /// Whether this proposal has been finalized (executed)
    pub finalized: bool,

    /// Proposal creation timestamp
    pub created_ts: i64,

    /// Dispute window end timestamp
    pub dispute_window_end_ts: i64,

    /// Nonce to allow multiple proposals per market (if needed)
    pub nonce: u64,

    /// Bump
    pub bump: u8,

    /// Reserved
    pub _reserved: [u8; 32],
}

impl ResolutionProposal {
    pub const LEN: usize = 8  // discriminator
        + 32  // market
        + 32  // proposer
        + 1   // proposed_outcome
        + (32 * MAX_MULTISIG_SIGNERS)  // approvals
        + 1   // approval_count
        + 1   // threshold
        + 1   // finalized
        + 8   // created_ts
        + 8   // dispute_window_end_ts
        + 8   // nonce
        + 1   // bump
        + 32; // _reserved

    pub fn has_approved(&self, pubkey: &Pubkey) -> bool {
        self.approvals[..self.approval_count as usize]
            .iter()
            .any(|a| a == pubkey)
    }

    pub fn has_reached_threshold(&self) -> bool {
        self.approval_count >= self.threshold
    }

    pub fn dispute_window_elapsed(&self, now: i64) -> bool {
        now >= self.dispute_window_end_ts
    }
}
