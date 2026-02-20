// programs/simpredict/src/state/protocol.rs

use anchor_lang::prelude::*;
use crate::constants::*;

/// Global protocol state account
/// PDA: ["protocol"]
#[account]
#[derive(Debug)]
pub struct Protocol {
    /// Version for migrations
    pub version: u8,

    /// Protocol authority (can update fees, pause, etc.)
    pub authority: Pubkey,

    /// Pending authority for 2-step transfer
    pub pending_authority: Option<Pubkey>,

    /// Fee vault where protocol fees accumulate
    pub fee_vault: Pubkey,

    /// Protocol-level fee in basis points
    pub protocol_fee_bps: u16,

    /// Default market creator fee in basis points
    pub market_fee_bps: u16,

    /// Total markets created
    pub total_markets: u64,

    /// Total volume in lamports
    pub total_volume: u64,

    /// Total fees collected in lamports
    pub total_fees: u64,

    /// Whether the protocol is paused (emergency stop)
    pub is_paused: bool,

    /// Timestamp of last pause/unpause
    pub pause_ts: i64,

    /// Multisig members for protocol governance
    pub multisig_members: [Pubkey; MAX_MULTISIG_SIGNERS],

    /// Number of active multisig members
    pub multisig_count: u8,

    /// Multisig threshold
    pub multisig_threshold: u8,

    /// Reserved space for future upgrades
    pub _reserved: [u8; 128],
}

impl Protocol {
    pub const LEN: usize = 8  // discriminator
        + 1   // version
        + 32  // authority
        + 33  // pending_authority (Option<Pubkey>)
        + 32  // fee_vault
        + 2   // protocol_fee_bps
        + 2   // market_fee_bps
        + 8   // total_markets
        + 8   // total_volume
        + 8   // total_fees
        + 1   // is_paused
        + 8   // pause_ts
        + (32 * MAX_MULTISIG_SIGNERS) // multisig_members
        + 1   // multisig_count
        + 1   // multisig_threshold
        + 128; // _reserved

    pub fn is_valid_multisig_member(&self, pubkey: &Pubkey) -> bool {
        self.multisig_members[..self.multisig_count as usize]
            .iter()
            .any(|m| m == pubkey)
    }
}
