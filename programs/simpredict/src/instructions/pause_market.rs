// programs/simpredict/src/instructions/pause_market.rs

use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::{MarketPausedEvent, ProtocolPaused};
use crate::constants::*;

// --- Pause/Unpause a specific market ---
#[derive(Accounts)]
pub struct PauseMarket<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        mut,
        constraint = !market.is_resolved() @ SimPredictError::MarketAlreadyResolved,
    )]
    pub market: Account<'info, Market>,

    /// Must be either protocol authority or market creator
    pub authority: Signer<'info>,
}

pub fn pause_market(ctx: Context<PauseMarket>, pause: bool) -> Result<()> {
    let clock = Clock::get()?;

    let authority_key = ctx.accounts.authority.key();
    let protocol_authority = ctx.accounts.protocol.authority;
    let market_creator = ctx.accounts.market.creator;

    // Only protocol authority or market creator can pause
    require!(
        authority_key == protocol_authority || authority_key == market_creator,
        SimPredictError::UnauthorizedAuthority
    );

    let market = &mut ctx.accounts.market;

    if pause {
        require!(
            market.status == MarketStatus::Active,
            SimPredictError::MarketPaused
        );
        market.status = MarketStatus::Paused;
    } else {
        require!(
            market.status == MarketStatus::Paused,
            SimPredictError::MarketPaused
        );
        market.status = MarketStatus::Active;
    }

    emit!(MarketPausedEvent {
        market: market.key(),
        authority: authority_key,
        paused: pause,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Market {} {}: authority={}",
        market.market_id,
        if pause { "paused" } else { "unpaused" },
        authority_key
    );

    Ok(())
}

// --- Pause/Unpause the entire protocol (emergency stop) ---
#[derive(Accounts)]
pub struct PauseProtocol<'info> {
    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = protocol.authority == authority.key() @ SimPredictError::UnauthorizedAuthority,
    )]
    pub protocol: Account<'info, Protocol>,

    pub authority: Signer<'info>,
}

pub fn pause_protocol(ctx: Context<PauseProtocol>, pause: bool) -> Result<()> {
    let clock = Clock::get()?;

    let protocol = &mut ctx.accounts.protocol;
    protocol.is_paused = pause;
    protocol.pause_ts = clock.unix_timestamp;

    emit!(ProtocolPaused {
        authority: ctx.accounts.authority.key(),
        paused: pause,
        timestamp: clock.unix_timestamp,
    });

    msg!(
        "Protocol {}: authority={}",
        if pause { "PAUSED (emergency stop)" } else { "resumed" },
        ctx.accounts.authority.key()
    );

    Ok(())
}

// --- Update protocol authority (2-step transfer) ---
#[derive(Accounts)]
pub struct TransferAuthority<'info> {
    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = protocol.authority == current_authority.key()
            @ SimPredictError::UnauthorizedAuthority,
    )]
    pub protocol: Account<'info, Protocol>,

    pub current_authority: Signer<'info>,
}

pub fn initiate_transfer_authority(
    ctx: Context<TransferAuthority>,
    new_authority: Pubkey,
) -> Result<()> {
    ctx.accounts.protocol.pending_authority = Some(new_authority);
    msg!("Authority transfer initiated to: {}", new_authority);
    Ok(())
}

#[derive(Accounts)]
pub struct AcceptAuthority<'info> {
    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = protocol.pending_authority == Some(new_authority.key())
            @ SimPredictError::UnauthorizedAuthority,
    )]
    pub protocol: Account<'info, Protocol>,

    pub new_authority: Signer<'info>,
}

pub fn accept_authority(ctx: Context<AcceptAuthority>) -> Result<()> {
    let protocol = &mut ctx.accounts.protocol;
    protocol.authority = ctx.accounts.new_authority.key();
    protocol.pending_authority = None;
    msg!("Protocol authority transferred to: {}", ctx.accounts.new_authority.key());
    Ok(())
}
