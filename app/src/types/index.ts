// app/src/types/index.ts

import { PublicKey } from '@solana/web3.js';
import BN from 'bn.js';

// -----------------------------------------------------------------------
// Market Types
// -----------------------------------------------------------------------

export type ResolutionType = 'OraclePrice' | 'Multisig';
export type MarketStatus = 'Active' | 'Paused' | 'Resolved' | 'Voided';
export type Outcome = 'YES' | 'NO';
export type PriceComparison = 'GreaterThanOrEqual' | 'LessThanOrEqual';

export interface Market {
  publicKey: PublicKey;
  marketId: BN;
  creator: PublicKey;
  name: string;
  description: string;
  resolutionType: ResolutionType;
  status: MarketStatus;
  winningOutcome: number; // 0=YES, 1=NO, 255=unresolved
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
  priceComparison: PriceComparison;
  strikePrice: BN;
  resolvedPrice: BN;
  lastYesPrice: number; // in PRICE_PRECISION units (1e6)
  lastTradeTs: BN;
}

export interface MarketView extends Market {
  yesPrice: number;    // 0-100 (percentage)
  noPrice: number;     // 0-100 (percentage)
  isExpired: boolean;
  isResolved: boolean;
  daysRemaining: number;
  totalLiquiditySOL: number;
}

// -----------------------------------------------------------------------
// Position Types
// -----------------------------------------------------------------------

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

export interface PositionView extends Position {
  currentValue: number; // in SOL
  pnl: number;          // in SOL
  yesSharesDisplay: number;
  noSharesDisplay: number;
}

// -----------------------------------------------------------------------
// Trade Types
// -----------------------------------------------------------------------

export interface TradeQuote {
  outcome: 0 | 1;
  sharesAmount: BN;
  cost: BN;
  fee: BN;
  totalCost: BN;
  pricePerShare: number;
  yesPrice: number;
  noPrice: number;
  priceImpact: number;
}

export interface TradeParams {
  marketPubkey: PublicKey;
  outcome: 0 | 1;
  sharesAmount: BN;
  maxCost: BN;
}

// -----------------------------------------------------------------------
// Protocol Types
// -----------------------------------------------------------------------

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

// -----------------------------------------------------------------------
// API / Indexer Types
// -----------------------------------------------------------------------

export interface MarketStats {
  marketId: string;
  volume24h: string;
  volume7d: string;
  tradeCount24h: number;
  uniqueTraders: number;
  currentYesPrice: number;
  priceHistory: PricePoint[];
}

export interface PricePoint {
  timestamp: number;
  yesPrice: number;
  noPrice: number;
  volume: string;
}

export interface Trade {
  signature: string;
  market: string;
  trader: string;
  outcome: 0 | 1;
  sharesAmount: string;
  costLamports: string;
  feeLamports: string;
  yesPriceAfter: number;
  noPriceAfter: number;
  timestamp: number;
  blockTime: number;
}

export interface LeaderboardEntry {
  user: string;
  totalPnl: string;
  totalVolume: string;
  tradeCount: number;
  marketsTraded: number;
}

// -----------------------------------------------------------------------
// UI State Types
// -----------------------------------------------------------------------

export interface Notification {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
  txSignature?: string;
  timestamp: number;
}

export interface WalletState {
  connected: boolean;
  publicKey: PublicKey | null;
  balance: number; // in SOL
}

export type SortOrder = 'asc' | 'desc';
export type MarketFilter = 'all' | 'active' | 'resolved' | 'expiring-soon';
export type MarketSort = 'volume' | 'created' | 'expiry' | 'liquidity';
