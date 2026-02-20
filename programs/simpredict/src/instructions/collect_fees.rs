// programs/simpredict/src/instructions/collect_fees.rs

use anchor_lang::prelude::*;
use crate::state::*;
use crate::errors::SimPredictError;
use crate::events::FeesCollected;
use crate::constants::*;

// --- Collect creator fees from a market ---
#[derive(Accounts)]
pub struct CollectMarketFees<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
    )]
    pub protocol: Account<'info, Protocol>,

    #[account(
        mut,
        constraint = market.creator == collector.key() @ SimPredictError::UnauthorizedMarketCreator,
    )]
    pub market: Account<'info, Market>,

    /// CHECK: Market vault - validated by market.vault
    #[account(
        mut,
        seeds = [MARKET_VAULT_SEED, market.key().as_ref()],
        bump,
        constraint = market_vault.key() == market.vault @ SimPredictError::InvalidVault,
    )]
    pub market_vault: SystemAccount<'info>,

    #[account(mut)]
    pub collector: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn collect_market_fees(ctx: Context<CollectMarketFees>) -> Result<()> {
    let clock = Clock::get()?;

    let fee_amount = ctx.accounts.market.accumulated_fees;
    require!(fee_amount > 0, SimPredictError::FeeVaultEmpty);

    // Reset accumulated fees
    ctx.accounts.market.accumulated_fees = 0;

    // Transfer from vault to creator
    let market_key = ctx.accounts.market.key();
    let vault_bump = ctx.bumps.market_vault;
    let vault_seeds = &[
        MARKET_VAULT_SEED,
        market_key.as_ref(),
        &[vault_bump],
    ];

    let ix = anchor_lang::solana_program::system_instruction::transfer(
        &ctx.accounts.market_vault.key(),
        &ctx.accounts.collector.key(),
        fee_amount,
    );

    anchor_lang::solana_program::program::invoke_signed(
        &ix,
        &[
            ctx.accounts.market_vault.to_account_info(),
            ctx.accounts.collector.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
        ],
        &[vault_seeds],
    )?;

    emit!(FeesCollected {
        market: ctx.accounts.market.key(),
        collector: ctx.accounts.collector.key(),
        fee_lamports: fee_amount,
        timestamp: clock.unix_timestamp,
    });

    msg!("Collected {} lamports in creator fees", fee_amount);

    Ok(())
}

// --- Collect protocol fees from fee vault ---
#[derive(Accounts)]
pub struct CollectProtocolFees<'info> {
    #[account(
        seeds = [PROTOCOL_SEED],
        bump,
        constraint = protocol.authority == collector.key() @ SimPredictError::UnauthorizedAuthority,
    )]
    pub protocol: Account<'info, Protocol>,

    /// CHECK: Protocol fee vault
    #[account(
        mut,
        seeds = [FEE_VAULT_SEED],
        bump,
        constraint = fee_vault.key() == protocol.fee_vault @ SimPredictError::InvalidVault,
    )]
    pub fee_vault: SystemAccount<'info>,

    #[account(mut)]
    pub collector: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn collect_protocol_fees(ctx: Context<CollectProtocolFees>) -> Result<()> {
    let clock = Clock::get()?;

    // Get vault balance (minus rent)
    let vault_lamports = ctx.accounts.fee_vault.lamports();
    let rent = Rent::get()?;
    let rent_exempt = rent.minimum_balance(0);

    let available = vault_lamports.saturating_sub(rent_exempt);
    require!(available > 0, SimPredictError::FeeVaultEmpty);

    // Transfer to collector
    let fee_bump = ctx.bumps.fee_vault;
    let fee_seeds = &[FEE_VAULT_SEED, &[fee_bump]];

    let ix = anchor_lang::solana_program::system_instruction::transfer(
        &ctx.accounts.fee_vault.key(),
        &ctx.accounts.collector.key(),
        available,
    );

    anchor_lang::solana_program::program::invoke_signed(
        &ix,
        &[
            ctx.accounts.fee_vault.to_account_info(),
            ctx.accounts.collector.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
        ],
        &[fee_seeds],
    )?;

    emit!(FeesCollected {
        market: Pubkey::default(), // Protocol-level, no specific market
        collector: ctx.accounts.collector.key(),
        fee_lamports: available,
        timestamp: clock.unix_timestamp,
    });

    msg!("Collected {} lamports in protocol fees", available);

    Ok(())
}
