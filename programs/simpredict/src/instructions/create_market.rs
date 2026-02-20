// programs/simpredict/src/instructions/create_market.rs

use anchor_lang::prelude::*;
use anchor_lang::system_program;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::MarketCreated;
use crate::constants::*;

#[derive(Accounts)]
#[instruction(params: CreateMarketParams)]
pub struct CreateMarket<'info> {
    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = !protocol.is_paused @ SimPredictError::ProtocolPaused,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        init,
        payer = creator,
        space = Market::LEN,
        seeds = [MARKET_SEED, creator.key().as_ref(), &protocol.total_markets.to_le_bytes()],
        bump,
    )]
    pub market: Account<'info, Market>,

    /// CHECK: Market vault is a PDA-controlled SOL account
    #[account(
        mut,
        seeds = [MARKET_VAULT_SEED, market.key().as_ref()],
        bump,
    )]
    pub market_vault: SystemAccount<'info>,

    /// CHECK: Fee vault PDA
    #[account(
        mut,
        seeds = [FEE_VAULT_SEED],
        bump,
    )]
    pub fee_vault: SystemAccount<'info>,

    #[account(mut)]
    pub creator: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CreateMarketParams {
    pub name: String,
    pub description: String,
    pub resolution_type: u8,
    pub expiry_ts: i64,
    pub lmsr_b: u64,
    pub creator_fee_bps: u16,

    // Oracle resolution params
    pub oracle_feed: Pubkey,
    pub price_comparison: u8, // 0 = GTE, 1 = LTE
    pub strike_price: i64,

    // Multisig resolution params
    pub multisig_members: Vec<Pubkey>,
    pub multisig_threshold: u8,

    // Initial liquidity deposit (lamports)
    pub initial_liquidity: u64,
}

pub fn create_market(
    ctx: Context<CreateMarket>,
    params: CreateMarketParams,
) -> Result<()> {
    let clock = Clock::get()?;

    // --- Validations ---
    require!(
        params.name.len() <= MAX_MARKET_NAME_LEN,
        SimPredictError::MarketNameTooLong
    );
    require!(
        params.description.len() <= MAX_MARKET_DESC_LEN,
        SimPredictError::MarketDescriptionTooLong
    );
    require!(
        params.expiry_ts > clock.unix_timestamp + MIN_MARKET_DURATION_SECS,
        SimPredictError::InvalidMarketDuration
    );
    require!(
        params.expiry_ts <= clock.unix_timestamp + MAX_MARKET_DURATION_SECS,
        SimPredictError::InvalidMarketDuration
    );
    require!(
        params.lmsr_b >= LMSR_B_MIN && params.lmsr_b <= LMSR_B_MAX,
        SimPredictError::InvalidLmsrB
    );

    let total_fee = params.creator_fee_bps as u32
        + ctx.accounts.protocol.protocol_fee_bps as u32;
    require!(
        total_fee <= MAX_TOTAL_FEE_BPS as u32,
        SimPredictError::InvalidFee
    );

    let resolution_type = ResolutionType::from_u8(params.resolution_type)
        .ok_or(SimPredictError::InvalidOutcome)?;

    if resolution_type == ResolutionType::Multisig {
        require!(
            !params.multisig_members.is_empty()
                && params.multisig_members.len() <= MAX_MULTISIG_SIGNERS,
            SimPredictError::InvalidMultisigSigner
        );
        require!(
            params.multisig_threshold >= 1
                && params.multisig_threshold <= params.multisig_members.len() as u8,
            SimPredictError::InvalidMultisigSigner
        );
    }

    // Require initial liquidity to be at least lmsr_b (ensures market is liquid)
    require!(
        params.initial_liquidity >= params.lmsr_b / 10,
        SimPredictError::InsufficientFunds
    );

    // --- Transfer initial liquidity to vault ---
    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.creator.to_account_info(),
                to: ctx.accounts.market_vault.to_account_info(),
            },
        ),
        params.initial_liquidity,
    )?;

    // --- Initialize market account ---
    let market = &mut ctx.accounts.market;
    let market_id = ctx.accounts.protocol.total_markets;

    // Set name
    let name_bytes = params.name.as_bytes();
    let mut name_arr = [0u8; MAX_MARKET_NAME_LEN];
    name_arr[..name_bytes.len()].copy_from_slice(name_bytes);
    market.name = name_arr;
    market.name_len = name_bytes.len() as u16;

    // Set description
    let desc_bytes = params.description.as_bytes();
    let mut desc_arr = [0u8; MAX_MARKET_DESC_LEN];
    desc_arr[..desc_bytes.len()].copy_from_slice(desc_bytes);
    market.description = desc_arr;
    market.description_len = desc_bytes.len() as u16;

    // Multisig members
    let mut multisig_arr = [Pubkey::default(); MAX_MULTISIG_SIGNERS];
    for (i, member) in params.multisig_members.iter().enumerate() {
        multisig_arr[i] = *member;
    }

    market.version = PROTOCOL_VERSION;
    market.market_id = market_id;
    market.creator = ctx.accounts.creator.key();
    market.resolution_type = resolution_type;
    market.status = MarketStatus::Active;
    market.winning_outcome = 255; // unresolved
    market.expiry_ts = params.expiry_ts;
    market.resolved_ts = 0;
    market.lmsr_b = params.lmsr_b;
    // Start with zero quantities (b provides subsidy implicitly)
    market.q = [0u64; NUM_OUTCOMES];
    market.vault = ctx.accounts.market_vault.key();
    market.fee_vault = ctx.accounts.fee_vault.key();
    market.total_collateral = params.initial_liquidity;
    market.accumulated_fees = 0;
    market.total_volume = 0;
    market.trade_count = 0;
    market.creator_fee_bps = params.creator_fee_bps;
    market.protocol_fee_bps = ctx.accounts.protocol.protocol_fee_bps;
    market.oracle_feed = params.oracle_feed;
    market.price_comparison = match params.price_comparison {
        0 => PriceComparison::GreaterThanOrEqual,
        _ => PriceComparison::LessThanOrEqual,
    };
    market.strike_price = params.strike_price;
    market.resolved_price = 0;
    market.multisig_members = multisig_arr;
    market.multisig_count = params.multisig_members.len() as u8;
    market.multisig_threshold = params.multisig_threshold;
    market.active_proposal = None;
    // Initial price: 0.5 (500_000 in PRICE_PRECISION units)
    market.last_yes_price = PRICE_PRECISION / 2;
    market.last_trade_ts = clock.unix_timestamp;
    market._reserved = [0u8; 64];

    // --- Update protocol stats ---
    let protocol = &mut ctx.accounts.protocol;
    protocol.total_markets = protocol.total_markets
        .checked_add(1)
        .ok_or(SimPredictError::MathOverflow)?;

    let oracle_feed_opt = if resolution_type == ResolutionType::OraclePrice {
        Some(params.oracle_feed)
    } else {
        None
    };

    emit!(MarketCreated {
        market: market.key(),
        creator: ctx.accounts.creator.key(),
        name: params.name.clone(),
        resolution_type: params.resolution_type,
        oracle_feed: oracle_feed_opt,
        expiry_ts: params.expiry_ts,
        lmsr_b: params.lmsr_b,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Market created: id={}, name={}, resolution={:?}, expiry={}",
        market_id,
        params.name,
        resolution_type,
        params.expiry_ts
    );

    Ok(())
}
