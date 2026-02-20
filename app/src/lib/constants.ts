// app/src/lib/constants.ts

import { PublicKey } from '@solana/web3.js';

// -----------------------------------------------------------------------
// Program Constants
// -----------------------------------------------------------------------

export const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || 'SiMPrEdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX'
);

export const PROTOCOL_SEED = Buffer.from('protocol');
export const MARKET_SEED = Buffer.from('market');
export const POSITION_SEED = Buffer.from('position');
export const PROPOSAL_SEED = Buffer.from('proposal');
export const MARKET_VAULT_SEED = Buffer.from('market_vault');
export const FEE_VAULT_SEED = Buffer.from('fee_vault');

// -----------------------------------------------------------------------
// Network
// -----------------------------------------------------------------------

export const SOLANA_NETWORK = process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet';

export const RPC_ENDPOINTS: Record<string, string> = {
  'mainnet-beta': process.env.NEXT_PUBLIC_RPC_ENDPOINT || 'https://api.mainnet-beta.solana.com',
  'devnet': process.env.NEXT_PUBLIC_RPC_ENDPOINT || 'https://api.devnet.solana.com',
  'localnet': 'http://localhost:8899',
};

export const WS_ENDPOINTS: Record<string, string> = {
  'mainnet-beta': process.env.NEXT_PUBLIC_WS_ENDPOINT || 'wss://api.mainnet-beta.solana.com',
  'devnet': process.env.NEXT_PUBLIC_WS_ENDPOINT || 'wss://api.devnet.solana.com',
  'localnet': 'ws://localhost:8900',
};

export const RPC_ENDPOINT = RPC_ENDPOINTS[SOLANA_NETWORK];
export const WS_ENDPOINT = WS_ENDPOINTS[SOLANA_NETWORK];

// -----------------------------------------------------------------------
// LMSR / Trading Constants
// -----------------------------------------------------------------------

export const LAMPORTS_PER_SOL = 1_000_000_000;
export const PRICE_PRECISION = 1_000_000; // 1e6 = 100%
export const BPS_DENOMINATOR = 10_000;

export const MIN_TRADE_SOL = 0.001;  // minimum trade in SOL
export const MAX_TRADE_SOL = 100_000; // maximum trade in SOL

export const DEFAULT_SLIPPAGE_BPS = 100; // 1% default slippage

// -----------------------------------------------------------------------
// UI Constants
// -----------------------------------------------------------------------

export const ITEMS_PER_PAGE = 20;
export const PRICE_CHART_INTERVALS = ['1H', '6H', '1D', '7D', '30D'] as const;
export type PriceChartInterval = typeof PRICE_CHART_INTERVALS[number];

export const OUTCOME_COLORS = {
  yes: '#22c55e', // green-500
  no: '#ef4444',  // red-500
};

export const INDEXER_URL = process.env.NEXT_PUBLIC_INDEXER_URL || 'http://localhost:3001';

// -----------------------------------------------------------------------
// Pyth Price Feeds (devnet)
// -----------------------------------------------------------------------

export const PYTH_FEEDS_DEVNET: Record<string, string> = {
  'BTC/USD': '4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo',
  'ETH/USD': 'EdVCmQ9FSPcVe5YySXDPCRmc8aDQLKJ9xvYBMZPie1Vw',
  'SOL/USD': 'J83w4HKfqxwcq3BEMMkPFSppX3gqekLyLJBexebFVkix',
};

export const PYTH_FEEDS_MAINNET: Record<string, string> = {
  'BTC/USD': 'GVXRSBjFk6e6J3NbVPXohDJetcTjaeeuykUpbQF8UoMU',
  'ETH/USD': 'JBu1AL4obBcCMqKBBxhpWCNUt136ijcuMZLFvTP7iWdB',
  'SOL/USD': 'H6ARHf6YXhGYeQfUzQNGk6rDNnLBQKrenN712K4AQJEG',
};

export const PYTH_FEEDS = SOLANA_NETWORK === 'mainnet-beta'
  ? PYTH_FEEDS_MAINNET
  : PYTH_FEEDS_DEVNET;
