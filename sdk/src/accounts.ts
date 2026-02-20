// sdk/src/accounts.ts
// PDA derivation and account fetching

import { Connection, PublicKey } from '@solana/web3.js';
import BN from 'bn.js';
import { Market, Position, Protocol } from './types';

export const PROTOCOL_SEED = Buffer.from('protocol');
export const MARKET_SEED = Buffer.from('market');
export const POSITION_SEED = Buffer.from('position');
export const PROPOSAL_SEED = Buffer.from('proposal');
export const MARKET_VAULT_SEED = Buffer.from('market_vault');
export const FEE_VAULT_SEED = Buffer.from('fee_vault');

export function getProtocolPDA(programId: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([PROTOCOL_SEED], programId);
}

export function getFeeVaultPDA(programId: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([FEE_VAULT_SEED], programId);
}

export function getMarketPDA(
  creator: PublicKey,
  marketId: BN,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [MARKET_SEED, creator.toBuffer(), marketId.toArrayLike(Buffer, 'le', 8)],
    programId
  );
}

export function getMarketVaultPDA(
  market: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [MARKET_VAULT_SEED, market.toBuffer()],
    programId
  );
}

export function getPositionPDA(
  market: PublicKey,
  user: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [POSITION_SEED, market.toBuffer(), user.toBuffer()],
    programId
  );
}

export function getProposalPDA(
  market: PublicKey,
  nonce: BN,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [PROPOSAL_SEED, market.toBuffer(), nonce.toArrayLike(Buffer, 'le', 8)],
    programId
  );
}
