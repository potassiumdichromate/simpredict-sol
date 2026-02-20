// programs/simpredict/src/instructions/initialize_protocol.rs

use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::ProtocolInitialized;
use crate::constants::*;

#[derive(Accounts)]
pub struct InitializeProtocol<'info> {
    #[account(
        init,
        payer = authority,
        space = Protocol::LEN,
        seeds = [PROTOCOL_SEED],
        bump,
    )]
    pub protocol: Account<'info, Protocol>,

    /// CHECK: Fee vault is a system account PDA
    #[account(
        seeds = [FEE_VAULT_SEED],
        bump,
    )]
    pub fee_vault: SystemAccount<'info>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(AnchorSerialize, AnchorDeserialize)]
pub struct InitializeProtocolParams {
    pub protocol_fee_bps: u16,
    pub market_fee_bps: u16,
    pub multisig_members: Vec<Pubkey>,
    pub multisig_threshold: u8,
}

pub fn initialize_protocol(
    ctx: Context<InitializeProtocol>,
    params: InitializeProtocolParams,
) -> Result<()> {
    let protocol = &mut ctx.accounts.protocol;

    // Validate fees
    require!(
        params.protocol_fee_bps <= MAX_TOTAL_FEE_BPS,
        SimPredictError::InvalidFee
    );
    require!(
        params.market_fee_bps <= MAX_TOTAL_FEE_BPS,
        SimPredictError::InvalidFee
    );
    require!(
        (params.protocol_fee_bps as u32 + params.market_fee_bps as u32) <= MAX_TOTAL_FEE_BPS as u32,
        SimPredictError::InvalidFee
    );

    // Validate multisig
    require!(
        params.multisig_members.len() <= MAX_MULTISIG_SIGNERS,
        SimPredictError::UnauthorizedAuthority
    );
    require!(
        params.multisig_threshold >= 1
            && params.multisig_threshold <= params.multisig_members.len() as u8,
        SimPredictError::UnauthorizedAuthority
    );

    // Initialize multisig members array
    let mut members = [Pubkey::default(); MAX_MULTISIG_SIGNERS];
    for (i, member) in params.multisig_members.iter().enumerate() {
        members[i] = *member;
    }

    protocol.version = PROTOCOL_VERSION;
    protocol.authority = ctx.accounts.authority.key();
    protocol.pending_authority = None;
    protocol.fee_vault = ctx.accounts.fee_vault.key();
    protocol.protocol_fee_bps = params.protocol_fee_bps;
    protocol.market_fee_bps = params.market_fee_bps;
    protocol.total_markets = 0;
    protocol.total_volume = 0;
    protocol.total_fees = 0;
    protocol.is_paused = false;
    protocol.pause_ts = 0;
    protocol.multisig_members = members;
    protocol.multisig_count = params.multisig_members.len() as u8;
    protocol.multisig_threshold = params.multisig_threshold;
    protocol._reserved = [0u8; 128];

    let clock = Clock::get()?;
    emit!(ProtocolInitialized {
        authority: ctx.accounts.authority.key(),
        protocol_fee_bps: params.protocol_fee_bps,
        market_fee_bps: params.market_fee_bps,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Protocol initialized: authority={}, protocol_fee={}bps, market_fee={}bps",
        ctx.accounts.authority.key(),
        params.protocol_fee_bps,
        params.market_fee_bps
    );

    Ok(())
}
