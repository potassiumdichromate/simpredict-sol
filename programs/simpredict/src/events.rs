// programs/simpredict/src/events.rs

use anchor_lang::prelude::*;

#[event]
pub struct ProtocolInitialized {
    pub authority: Pubkey,
    pub protocol_fee_bps: u16,
    pub market_fee_bps: u16,
    pub timestamp: i64,
}

#[event]
pub struct ProtocolPaused {
    pub authority: Pubkey,
    pub paused: bool,
    pub timestamp: i64,
}

#[event]
pub struct ProtocolFeeUpdated {
    pub authority: Pubkey,
    pub old_fee_bps: u16,
    pub new_fee_bps: u16,
    pub timestamp: i64,
}

#[event]
pub struct MarketCreated {
    pub market: Pubkey,
    pub creator: Pubkey,
    pub name: String,
    pub resolution_type: u8,
    pub oracle_feed: Option<Pubkey>,
    pub expiry_ts: i64,
    pub lmsr_b: u64,
    pub timestamp: i64,
}

#[event]
pub struct MarketPausedEvent {
    pub market: Pubkey,
    pub authority: Pubkey,
    pub paused: bool,
    pub timestamp: i64,
}

#[event]
pub struct SharesBought {
    pub market: Pubkey,
    pub buyer: Pubkey,
    pub outcome: u8,
    pub shares_amount: u64,
    pub cost_lamports: u64,
    pub fee_lamports: u64,
    pub yes_price_after: u64,
    pub no_price_after: u64,
    pub timestamp: i64,
}

#[event]
pub struct SharesSold {
    pub market: Pubkey,
    pub seller: Pubkey,
    pub outcome: u8,
    pub shares_amount: u64,
    pub proceeds_lamports: u64,
    pub fee_lamports: u64,
    pub yes_price_after: u64,
    pub no_price_after: u64,
    pub timestamp: i64,
}

#[event]
pub struct MarketResolvedOracle {
    pub market: Pubkey,
    pub resolver: Pubkey,
    pub winning_outcome: u8,
    pub oracle_price: i64,
    pub strike_price: i64,
    pub timestamp: i64,
}

#[event]
pub struct ResolutionProposed {
    pub proposal: Pubkey,
    pub market: Pubkey,
    pub proposer: Pubkey,
    pub proposed_outcome: u8,
    pub timestamp: i64,
}

#[event]
pub struct ResolutionApproved {
    pub proposal: Pubkey,
    pub market: Pubkey,
    pub approver: Pubkey,
    pub approval_count: u8,
    pub threshold: u8,
    pub timestamp: i64,
}

#[event]
pub struct MarketResolvedMultisig {
    pub market: Pubkey,
    pub proposal: Pubkey,
    pub winning_outcome: u8,
    pub approval_count: u8,
    pub timestamp: i64,
}

#[event]
pub struct SharesRedeemed {
    pub market: Pubkey,
    pub redeemer: Pubkey,
    pub outcome: u8,
    pub shares_amount: u64,
    pub payout_lamports: u64,
    pub timestamp: i64,
}

#[event]
pub struct FeesCollected {
    pub market: Pubkey,
    pub collector: Pubkey,
    pub fee_lamports: u64,
    pub timestamp: i64,
}

#[event]
pub struct CircuitBreakerTriggered {
    pub market: Pubkey,
    pub trader: Pubkey,
    pub outcome: u8,
    pub price_before: u64,
    pub price_after_calc: u64,
    pub timestamp: i64,
}
