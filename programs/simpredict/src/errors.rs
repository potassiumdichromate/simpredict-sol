// programs/simpredict/src/errors.rs

use anchor_lang::prelude::*;

#[error_code]
pub enum SimPredictError {
    // --- Protocol Errors ---
    #[msg("Protocol is paused")]
    ProtocolPaused,

    #[msg("Unauthorized: caller is not the protocol authority")]
    UnauthorizedAuthority,

    #[msg("Protocol already initialized")]
    AlreadyInitialized,

    #[msg("Invalid fee: exceeds maximum allowed basis points")]
    InvalidFee,

    // --- Market Errors ---
    #[msg("Market is paused")]
    MarketPaused,

    #[msg("Market is already resolved")]
    MarketAlreadyResolved,

    #[msg("Market has not yet resolved")]
    MarketNotResolved,

    #[msg("Market has expired")]
    MarketExpired,

    #[msg("Market has not expired yet")]
    MarketNotExpired,

    #[msg("Market name too long")]
    MarketNameTooLong,

    #[msg("Market description too long")]
    MarketDescriptionTooLong,

    #[msg("Invalid market duration")]
    InvalidMarketDuration,

    #[msg("Invalid LMSR b parameter: out of bounds")]
    InvalidLmsrB,

    #[msg("Invalid outcome: must be YES (0) or NO (1)")]
    InvalidOutcome,

    #[msg("Unauthorized: caller is not the market creator")]
    UnauthorizedMarketCreator,

    // --- Trading Errors ---
    #[msg("Trade amount below minimum")]
    TradeBelowMinimum,

    #[msg("Trade amount above maximum")]
    TradeAboveMaximum,

    #[msg("Slippage tolerance exceeded")]
    SlippageExceeded,

    #[msg("Insufficient funds in user account")]
    InsufficientFunds,

    #[msg("Insufficient position balance")]
    InsufficientPosition,

    #[msg("Circuit breaker triggered: price movement too large")]
    CircuitBreakerTriggered,

    #[msg("Zero cost trade not allowed")]
    ZeroCostTrade,

    // --- Oracle Errors ---
    #[msg("Oracle account is stale")]
    OracleStale,

    #[msg("Oracle price is invalid or negative")]
    OracleInvalidPrice,

    #[msg("Oracle confidence interval too wide")]
    OracleConfidenceTooWide,

    #[msg("Oracle feed ID mismatch")]
    OracleFeedMismatch,

    #[msg("Oracle price condition not met")]
    OraclePriceConditionNotMet,

    // --- Resolution Errors ---
    #[msg("Dispute window has not elapsed")]
    DisputeWindowActive,

    #[msg("Dispute window has elapsed")]
    DisputeWindowElapsed,

    #[msg("Insufficient multisig approvals")]
    InsufficientApprovals,

    #[msg("Signer has already approved this proposal")]
    AlreadyApproved,

    #[msg("Signer is not a valid multisig member")]
    InvalidMultisigSigner,

    #[msg("Resolution proposal does not match market")]
    ProposalMarketMismatch,

    #[msg("Cannot propose resolution before market expiry")]
    ResolutionBeforeExpiry,

    // --- Math Errors ---
    #[msg("Arithmetic overflow")]
    MathOverflow,

    #[msg("Arithmetic underflow")]
    MathUnderflow,

    #[msg("Division by zero")]
    DivisionByZero,

    #[msg("Fixed-point conversion error")]
    FixedPointError,

    #[msg("Logarithm domain error: input must be positive")]
    LogDomainError,

    #[msg("Exponential overflow: result too large")]
    ExpOverflow,

    // --- Account Errors ---
    #[msg("Invalid vault account")]
    InvalidVault,

    #[msg("Invalid PDA derivation")]
    InvalidPDA,

    #[msg("Account discriminator mismatch")]
    DiscriminatorMismatch,

    // --- Redemption Errors ---
    #[msg("Nothing to redeem: position is empty")]
    NothingToRedeem,

    #[msg("Wrong outcome: position on losing side")]
    WrongOutcome,

    // --- Fee Errors ---
    #[msg("Fee vault is empty")]
    FeeVaultEmpty,
}
