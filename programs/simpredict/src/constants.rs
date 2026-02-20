// programs/simpredict/src/constants.rs

/// Protocol version
pub const PROTOCOL_VERSION: u8 = 1;

/// Seed prefixes for PDAs
pub const PROTOCOL_SEED: &[u8] = b"protocol";
pub const MARKET_SEED: &[u8] = b"market";
pub const POSITION_SEED: &[u8] = b"position";
pub const PROPOSAL_SEED: &[u8] = b"proposal";
pub const MARKET_VAULT_SEED: &[u8] = b"market_vault";
pub const FEE_VAULT_SEED: &[u8] = b"fee_vault";

/// LMSR liquidity parameter b (Q64.64 fixed-point)
/// b = 1000 SOL in lamports: 1000 * 1e9 = 1_000_000_000_000
/// In Q64.64: b_fp = 1_000_000_000_000 << 64
/// We store b as a u64 in lamports for simplicity, then scale internally
pub const LMSR_B_DEFAULT: u64 = 1_000_000_000_000; // 1000 SOL in lamports

/// Maximum LMSR b parameter (10000 SOL)
pub const LMSR_B_MAX: u64 = 10_000_000_000_000;

/// Minimum LMSR b parameter (10 SOL)
pub const LMSR_B_MIN: u64 = 10_000_000_000;

/// Fee basis points (100 = 1%)
pub const DEFAULT_PROTOCOL_FEE_BPS: u16 = 200; // 2%
pub const DEFAULT_MARKET_FEE_BPS: u16 = 100;   // 1%
pub const MAX_TOTAL_FEE_BPS: u16 = 500;         // 5% max

/// Basis points denominator
pub const BPS_DENOMINATOR: u64 = 10_000;

/// Max name length for markets
pub const MAX_MARKET_NAME_LEN: usize = 128;

/// Max description length
pub const MAX_MARKET_DESC_LEN: usize = 512;

/// Max number of oracles per market
pub const MAX_ORACLES: usize = 4;

/// Multisig threshold
pub const DEFAULT_MULTISIG_THRESHOLD: u8 = 3;
pub const MAX_MULTISIG_SIGNERS: usize = 7;

/// Dispute window in seconds (48 hours)
pub const DISPUTE_WINDOW_SECS: i64 = 48 * 60 * 60;

/// Oracle staleness tolerance in seconds (60 seconds for Pyth)
pub const ORACLE_STALENESS_THRESHOLD: i64 = 60;

/// Oracle confidence interval max ratio (5% of price)
pub const ORACLE_CONFIDENCE_MAX_BPS: u64 = 500;

/// Min/max shares per trade
pub const MIN_TRADE_AMOUNT: u64 = 1_000_000; // 0.001 SOL
pub const MAX_TRADE_AMOUNT: u64 = 100_000_000_000_000; // 100,000 SOL

/// Circuit breaker: max price movement per trade (30%)
pub const CIRCUIT_BREAKER_MAX_PRICE_MOVE_BPS: u64 = 3000;

/// Q64.64 scale factor
pub const Q64: u128 = 1u128 << 64;

/// Lamports per SOL
pub const LAMPORTS_PER_SOL: u64 = 1_000_000_000;

/// Maximum market duration in seconds (1 year)
pub const MAX_MARKET_DURATION_SECS: i64 = 365 * 24 * 60 * 60;

/// Minimum market duration in seconds (1 hour)
pub const MIN_MARKET_DURATION_SECS: i64 = 60 * 60;

/// Number of outcome slots (YES = 0, NO = 1)
pub const NUM_OUTCOMES: usize = 2;
pub const OUTCOME_YES: u8 = 0;
pub const OUTCOME_NO: u8 = 1;

/// Precision for price representation (1e6 = 100.0000%)
pub const PRICE_PRECISION: u64 = 1_000_000;
