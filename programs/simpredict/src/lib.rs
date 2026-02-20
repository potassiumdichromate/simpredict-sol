// programs/simpredict/src/lib.rs
//
// SimPredict - Binary Prediction Marketplace on Solana
// Built with Anchor 0.30.x
//
// Architecture:
//   - Binary YES/NO markets only
//   - LMSR-based AMM pricing (Q64.64 fixed-point, no floats)
//   - Oracle resolution via Pyth
//   - Multisig resolution with dispute window
//   - Circuit breakers and pause mechanisms
//   - SOL native (lamports) as base currency

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod math;
pub mod state;

use instructions::*;

declare_id!("SiMPrEdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX");

#[program]
pub mod simpredict {
    use super::*;

    // -----------------------------------------------------------------------
    // Protocol Administration
    // -----------------------------------------------------------------------

    /// Initialize the global protocol state. Called once by the deployer.
    pub fn initialize_protocol(
        ctx: Context<InitializeProtocol>,
        params: InitializeProtocolParams,
    ) -> Result<()> {
        instructions::initialize_protocol(ctx, params)
    }

    /// Emergency pause/unpause the entire protocol.
    pub fn pause_protocol(ctx: Context<PauseProtocol>, pause: bool) -> Result<()> {
        instructions::pause_protocol(ctx, pause)
    }

    /// Initiate a 2-step authority transfer.
    pub fn initiate_transfer_authority(
        ctx: Context<TransferAuthority>,
        new_authority: Pubkey,
    ) -> Result<()> {
        instructions::initiate_transfer_authority(ctx, new_authority)
    }

    /// Accept pending authority transfer.
    pub fn accept_authority(ctx: Context<AcceptAuthority>) -> Result<()> {
        instructions::accept_authority(ctx)
    }

    // -----------------------------------------------------------------------
    // Market Lifecycle
    // -----------------------------------------------------------------------

    /// Create a new binary prediction market.
    pub fn create_market(
        ctx: Context<CreateMarket>,
        params: CreateMarketParams,
    ) -> Result<()> {
        instructions::create_market(ctx, params)
    }

    /// Pause or unpause a specific market (protocol authority or market creator).
    pub fn pause_market(ctx: Context<PauseMarket>, pause: bool) -> Result<()> {
        instructions::pause_market(ctx, pause)
    }

    // -----------------------------------------------------------------------
    // Trading
    // -----------------------------------------------------------------------

    /// Buy YES or NO shares in a market using LMSR pricing.
    pub fn buy_shares(
        ctx: Context<BuyShares>,
        params: BuySharesParams,
    ) -> Result<()> {
        instructions::buy_shares(ctx, params)
    }

    // -----------------------------------------------------------------------
    // Resolution - Oracle
    // -----------------------------------------------------------------------

    /// Resolve a market using Pyth oracle price data.
    /// Permissionless - anyone can call after market expiry.
    pub fn resolve_oracle(ctx: Context<ResolveOracle>) -> Result<()> {
        instructions::resolve_oracle(ctx)
    }

    // -----------------------------------------------------------------------
    // Resolution - Multisig
    // -----------------------------------------------------------------------

    /// Propose a resolution outcome for a multisig-resolved market.
    /// Proposer must be a multisig member; auto-approves for proposer.
    pub fn propose_resolution(
        ctx: Context<ProposeResolution>,
        proposed_outcome: u8,
        nonce: u64,
    ) -> Result<()> {
        instructions::propose_resolution(ctx, proposed_outcome, nonce)
    }

    /// Approve an existing resolution proposal.
    pub fn approve_resolution(ctx: Context<ApproveResolution>) -> Result<()> {
        instructions::approve_resolution(ctx)
    }

    /// Finalize a resolution after dispute window has elapsed.
    /// Permissionless - anyone can call.
    pub fn finalize_resolution(ctx: Context<FinalizeResolution>) -> Result<()> {
        instructions::finalize_resolution(ctx)
    }

    // -----------------------------------------------------------------------
    // Redemption
    // -----------------------------------------------------------------------

    /// Redeem winning shares for SOL after market resolution.
    pub fn redeem_shares(ctx: Context<RedeemShares>) -> Result<()> {
        instructions::redeem_shares(ctx)
    }

    // -----------------------------------------------------------------------
    // Fee Collection
    // -----------------------------------------------------------------------

    /// Collect creator fees from a specific market.
    pub fn collect_market_fees(ctx: Context<CollectMarketFees>) -> Result<()> {
        instructions::collect_market_fees(ctx)
    }

    /// Collect protocol fees from the global fee vault.
    pub fn collect_protocol_fees(ctx: Context<CollectProtocolFees>) -> Result<()> {
        instructions::collect_protocol_fees(ctx)
    }
}
