// sdk/src/instructions.ts
// Instruction builders using the Anchor program client

import {
  PublicKey,
  TransactionInstruction,
  SystemProgram,
} from '@solana/web3.js';
import BN from 'bn.js';
import {
  CreateMarketParams,
  BuySharesParams,
  InitializeProtocolParams,
} from './types';
import {
  getProtocolPDA,
  getFeeVaultPDA,
  getMarketPDA,
  getMarketVaultPDA,
  getPositionPDA,
} from './accounts';

// In production, these would use the Anchor Program client:
// const program = new Program(IDL, programId, provider);
// return program.methods.createMarket(params).accounts({...}).instruction();

// This file provides the account structure for each instruction.
// Wire up with the actual IDL-generated client after `anchor build`.

export function getInitializeProtocolAccounts(
  authority: PublicKey,
  programId: PublicKey
): Record<string, PublicKey> {
  const [protocol] = getProtocolPDA(programId);
  const [feeVault] = getFeeVaultPDA(programId);

  return {
    protocol,
    feeVault,
    authority,
    systemProgram: SystemProgram.programId,
  };
}

export function getCreateMarketAccounts(
  creator: PublicKey,
  marketId: BN,
  programId: PublicKey
): Record<string, PublicKey> {
  const [protocol] = getProtocolPDA(programId);
  const [market] = getMarketPDA(creator, marketId, programId);
  const [marketVault] = getMarketVaultPDA(market, programId);
  const [feeVault] = getFeeVaultPDA(programId);

  return {
    protocol,
    market,
    marketVault,
    feeVault,
    creator,
    systemProgram: SystemProgram.programId,
  };
}

export function getBuySharesAccounts(
  market: PublicKey,
  buyer: PublicKey,
  programId: PublicKey
): Record<string, PublicKey> {
  const [protocol] = getProtocolPDA(programId);
  const [position] = getPositionPDA(market, buyer, programId);
  const [marketVault] = getMarketVaultPDA(market, programId);
  const [feeVault] = getFeeVaultPDA(programId);

  return {
    protocol,
    market,
    position,
    marketVault,
    feeVault,
    buyer,
    systemProgram: SystemProgram.programId,
  };
}

export function getRedeemSharesAccounts(
  market: PublicKey,
  redeemer: PublicKey,
  programId: PublicKey
): Record<string, PublicKey> {
  const [protocol] = getProtocolPDA(programId);
  const [position] = getPositionPDA(market, redeemer, programId);
  const [marketVault] = getMarketVaultPDA(market, programId);

  return {
    protocol,
    market,
    position,
    marketVault,
    redeemer,
    systemProgram: SystemProgram.programId,
  };
}
