// sdk/src/types.ts

import { PublicKey } from '@solana/web3.js';
import BN from 'bn.js';

export type ResolutionType = 'OraclePrice' | 'Multisig';
export type MarketStatus = 'Active' | 'Paused' | 'Resolved' | 'Voided';

export interface InitializeProtocolParams {
  protocolFeeBps: number;
  marketFeeBps: number;
  multisigMembers: PublicKey[];
  multisigThreshold: number;
}

export interface CreateMarketParams {
  name: string;
  description: string;
  resolutionType: 0 | 1; // 0=OraclePrice, 1=Multisig
  expiryTs: BN;
  lmsrB: BN;
  creatorFeeBps: number;
  oracleFeed: PublicKey;
  priceComparison: 0 | 1; // 0=GTE, 1=LTE
  strikePrice: BN;
  multisigMembers: PublicKey[];
  multisigThreshold: number;
  initialLiquidity: BN;
}

export interface BuySharesParams {
  outcome: 0 | 1;
  sharesAmount: BN;
  maxCost: BN;
}

export interface Market {
  publicKey: PublicKey;
  version: number;
  marketId: BN;
  creator: PublicKey;
  name: string;
  description: string;
  resolutionType: ResolutionType;
  status: MarketStatus;
  winningOutcome: number;
  expiryTs: BN;
  resolvedTs: BN;
  lmsrB: BN;
  qYes: BN;
  qNo: BN;
  vault: PublicKey;
  feeVault: PublicKey;
  totalCollateral: BN;
  accumulatedFees: BN;
  totalVolume: BN;
  tradeCount: BN;
  creatorFeeBps: number;
  protocolFeeBps: number;
  oracleFeed: PublicKey;
  strikePrice: BN;
  resolvedPrice: BN;
  lastYesPrice: BN;
  lastTradeTs: BN;
}

export interface Position {
  publicKey: PublicKey;
  market: PublicKey;
  user: PublicKey;
  yesShares: BN;
  noShares: BN;
  totalCostYes: BN;
  totalCostNo: BN;
  tradeCount: number;
  redeemed: boolean;
  firstTradeTs: BN;
  lastTradeTs: BN;
}

export interface Protocol {
  publicKey: PublicKey;
  version: number;
  authority: PublicKey;
  feeVault: PublicKey;
  protocolFeeBps: number;
  marketFeeBps: number;
  totalMarkets: BN;
  totalVolume: BN;
  totalFees: BN;
  isPaused: boolean;
}

export interface SimPredictSDKConfig {
  programId: PublicKey;
  commitment?: 'processed' | 'confirmed' | 'finalized';
}
