// programs/simpredict/src/state/position.rs

use anchor_lang::prelude::*;
use crate::constants::NUM_OUTCOMES;

/// User's position in a specific market
/// PDA: ["position", market, user]
#[account]
#[derive(Debug)]
pub struct Position {
    /// Market this position belongs to
    pub market: Pubkey,

    /// User who owns this position
    pub user: Pubkey,

    /// Shares held per outcome: [yes_shares, no_shares]
    /// Shares are in lamport-shares (1e9 = 1 full share)
    pub shares: [u64; NUM_OUTCOMES],

    /// Total SOL spent buying YES shares (lamports, for P&L tracking)
    pub total_cost: [u64; NUM_OUTCOMES],

    /// Total trades made
    pub trade_count: u32,

    /// Whether shares have been redeemed
    pub redeemed: bool,

    /// Timestamp of first trade
    pub first_trade_ts: i64,

    /// Timestamp of last trade
    pub last_trade_ts: i64,

    /// Bump for PDA
    pub bump: u8,

    /// Reserved
    pub _reserved: [u8; 32],
}

impl Position {
    pub const LEN: usize = 8  // discriminator
        + 32  // market
        + 32  // user
        + (8 * NUM_OUTCOMES)  // shares
        + (8 * NUM_OUTCOMES)  // total_cost
        + 4   // trade_count
        + 1   // redeemed
        + 8   // first_trade_ts
        + 8   // last_trade_ts
        + 1   // bump
        + 32; // _reserved

    pub fn yes_shares(&self) -> u64 {
        self.shares[0]
    }

    pub fn no_shares(&self) -> u64 {
        self.shares[1]
    }

    pub fn total_shares(&self) -> u64 {
        self.shares[0].saturating_add(self.shares[1])
    }

    pub fn is_empty(&self) -> bool {
        self.shares[0] == 0 && self.shares[1] == 0
    }
}
