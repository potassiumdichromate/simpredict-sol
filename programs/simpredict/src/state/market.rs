// programs/simpredict/src/state/market.rs

use anchor_lang::prelude::*;
use crate::constants::*;

/// Resolution mechanism type
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ResolutionType {
    /// Resolved by Pyth oracle price crossing a threshold
    OraclePrice = 0,
    /// Resolved by multisig committee
    Multisig = 1,
}

impl ResolutionType {
    pub fn from_u8(v: u8) -> Option<Self> {
        match v {
            0 => Some(ResolutionType::OraclePrice),
            1 => Some(ResolutionType::Multisig),
            _ => None,
        }
    }
}

/// Market status
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum MarketStatus {
    Active = 0,
    Paused = 1,
    Resolved = 2,
    Voided = 3,
}

/// Comparison operator for oracle price conditions
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum PriceComparison {
    /// YES if price >= strike
    GreaterThanOrEqual = 0,
    /// YES if price <= strike
    LessThanOrEqual = 1,
}

/// Binary prediction market account
/// PDA: ["market", creator, market_id]
#[account]
#[derive(Debug)]
pub struct Market {
    /// Version for future migrations
    pub version: u8,

    /// Unique market ID (sequential from protocol)
    pub market_id: u64,

    /// Market creator
    pub creator: Pubkey,

    /// Market name / question
    pub name: [u8; MAX_MARKET_NAME_LEN],
    pub name_len: u16,

    /// Market description
    pub description: [u8; MAX_MARKET_DESC_LEN],
    pub description_len: u16,

    /// Resolution type
    pub resolution_type: ResolutionType,

    /// Current market status
    pub status: MarketStatus,

    /// Winning outcome: 0=YES, 1=NO, 255=unresolved
    pub winning_outcome: u8,

    /// Market expiry timestamp
    pub expiry_ts: i64,

    /// Resolution timestamp (when actually resolved)
    pub resolved_ts: i64,

    /// LMSR liquidity parameter b in lamports
    pub lmsr_b: u64,

    /// LMSR share quantities: [q_yes, q_no]
    /// These are scaled in lamport-shares (1e9 = 1 share)
    pub q: [u64; NUM_OUTCOMES],

    /// SOL vault for this market (holds all locked collateral)
    pub vault: Pubkey,

    /// Fee vault accumulator for this market
    pub fee_vault: Pubkey,

    /// Total collateral locked in lamports
    pub total_collateral: u64,

    /// Accumulated fees in lamports (not yet withdrawn)
    pub accumulated_fees: u64,

    /// Total trading volume in lamports
    pub total_volume: u64,

    /// Total number of trades
    pub trade_count: u64,

    /// Creator fee in basis points (set at creation)
    pub creator_fee_bps: u16,

    /// Protocol fee in basis points (set at creation)
    pub protocol_fee_bps: u16,

    // --- Oracle Resolution Fields ---
    /// Pyth price feed account (for oracle-resolved markets)
    pub oracle_feed: Pubkey,

    /// Oracle price condition comparison type
    pub price_comparison: PriceComparison,

    /// Strike price in oracle decimals (e.g., $50,000 * 10^8 for BTC)
    pub strike_price: i64,

    /// Oracle price at resolution
    pub resolved_price: i64,

    // --- Multisig Resolution Fields ---
    /// Multisig members who can vote on resolution
    pub multisig_members: [Pubkey; MAX_MULTISIG_SIGNERS],
    pub multisig_count: u8,
    pub multisig_threshold: u8,

    /// Active resolution proposal PDA
    pub active_proposal: Option<Pubkey>,

    /// Circuit breaker: last YES price (in PRICE_PRECISION units)
    pub last_yes_price: u64,

    /// Timestamp of last trade (for circuit breaker)
    pub last_trade_ts: i64,

    /// Reserved
    pub _reserved: [u8; 64],
}

impl Market {
    pub const LEN: usize = 8   // discriminator
        + 1   // version
        + 8   // market_id
        + 32  // creator
        + MAX_MARKET_NAME_LEN  // name
        + 2   // name_len
        + MAX_MARKET_DESC_LEN  // description
        + 2   // description_len
        + 1   // resolution_type
        + 1   // status
        + 1   // winning_outcome
        + 8   // expiry_ts
        + 8   // resolved_ts
        + 8   // lmsr_b
        + (8 * NUM_OUTCOMES)  // q
        + 32  // vault
        + 32  // fee_vault
        + 8   // total_collateral
        + 8   // accumulated_fees
        + 8   // total_volume
        + 8   // trade_count
        + 2   // creator_fee_bps
        + 2   // protocol_fee_bps
        + 32  // oracle_feed
        + 1   // price_comparison
        + 8   // strike_price
        + 8   // resolved_price
        + (32 * MAX_MULTISIG_SIGNERS) // multisig_members
        + 1   // multisig_count
        + 1   // multisig_threshold
        + 33  // active_proposal (Option<Pubkey>)
        + 8   // last_yes_price
        + 8   // last_trade_ts
        + 64; // _reserved

    pub fn is_active(&self) -> bool {
        self.status == MarketStatus::Active
    }

    pub fn is_resolved(&self) -> bool {
        self.status == MarketStatus::Resolved
    }

    pub fn is_expired(&self, now: i64) -> bool {
        now >= self.expiry_ts
    }

    pub fn get_name(&self) -> &str {
        let len = self.name_len as usize;
        std::str::from_utf8(&self.name[..len]).unwrap_or("")
    }

    pub fn get_description(&self) -> &str {
        let len = self.description_len as usize;
        std::str::from_utf8(&self.description[..len]).unwrap_or("")
    }

    pub fn total_fee_bps(&self) -> u16 {
        self.creator_fee_bps.saturating_add(self.protocol_fee_bps)
    }
}
