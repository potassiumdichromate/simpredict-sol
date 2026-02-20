// sdk/src/client.ts
// Main SimPredict SDK client

import {
  Connection,
  PublicKey,
  Keypair,
  Transaction,
  SendOptions,
  Commitment,
} from '@solana/web3.js';
import { AnchorProvider, Program, Wallet, BN } from '@coral-xyz/anchor';
import {
  Market,
  Position,
  Protocol,
  CreateMarketParams,
  BuySharesParams,
  InitializeProtocolParams,
  SimPredictSDKConfig,
} from './types';
import {
  getProtocolPDA,
  getFeeVaultPDA,
  getMarketPDA,
  getMarketVaultPDA,
  getPositionPDA,
  getProposalPDA,
} from './accounts';
import { getQuote, TradeQuote } from './utils/lmsr';
import { addSlippage } from './utils/math';

const DEFAULT_PROGRAM_ID = new PublicKey(
  'SiMPrEdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX'
);

export class SimPredictClient {
  readonly programId: PublicKey;
  readonly connection: Connection;
  private commitment: Commitment;

  // Anchor program instance (set after IDL is available)
  // private program: Program<Simpredict>;

  constructor(
    connection: Connection,
    config: Partial<SimPredictSDKConfig> = {}
  ) {
    this.connection = connection;
    this.programId = config.programId ?? DEFAULT_PROGRAM_ID;
    this.commitment = config.commitment ?? 'confirmed';
  }

  // -----------------------------------------------------------------------
  // Protocol
  // -----------------------------------------------------------------------

  async getProtocol(): Promise<Protocol | null> {
    const [protocolPDA] = getProtocolPDA(this.programId);
    const accountInfo = await this.connection.getAccountInfo(
      protocolPDA,
      this.commitment
    );
    if (!accountInfo) return null;

    // In production: return this.program.account.protocol.fetch(protocolPDA);
    // For now, return PDA address
    return {
      publicKey: protocolPDA,
    } as Protocol;
  }

  // -----------------------------------------------------------------------
  // Markets
  // -----------------------------------------------------------------------

  async getMarket(marketPubkey: PublicKey): Promise<Market | null> {
    const accountInfo = await this.connection.getAccountInfo(
      marketPubkey,
      this.commitment
    );
    if (!accountInfo) return null;

    // In production: return this.program.account.market.fetch(marketPubkey);
    return { publicKey: marketPubkey } as Market;
  }

  async getAllMarkets(): Promise<Market[]> {
    // In production: return this.program.account.market.all();
    return [];
  }

  // -----------------------------------------------------------------------
  // Positions
  // -----------------------------------------------------------------------

  async getPosition(
    market: PublicKey,
    user: PublicKey
  ): Promise<Position | null> {
    const [positionPDA] = getPositionPDA(market, user, this.programId);
    const accountInfo = await this.connection.getAccountInfo(
      positionPDA,
      this.commitment
    );
    if (!accountInfo) return null;

    // In production: return this.program.account.position.fetch(positionPDA);
    return { publicKey: positionPDA } as Position;
  }

  // -----------------------------------------------------------------------
  // Quotes
  // -----------------------------------------------------------------------

  getTradeQuote(
    market: Market,
    outcome: 0 | 1,
    sharesAmount: BN
  ): TradeQuote {
    const totalFeeBps = market.protocolFeeBps + market.creatorFeeBps;
    return getQuote(
      market.qYes,
      market.qNo,
      market.lmsrB,
      outcome,
      sharesAmount,
      totalFeeBps
    );
  }

  // -----------------------------------------------------------------------
  // PDAs (exposed for convenience)
  // -----------------------------------------------------------------------

  getProtocolPDA(): [PublicKey, number] {
    return getProtocolPDA(this.programId);
  }

  getMarketPDA(creator: PublicKey, marketId: BN): [PublicKey, number] {
    return getMarketPDA(creator, marketId, this.programId);
  }

  getMarketVaultPDA(market: PublicKey): [PublicKey, number] {
    return getMarketVaultPDA(market, this.programId);
  }

  getPositionPDA(market: PublicKey, user: PublicKey): [PublicKey, number] {
    return getPositionPDA(market, user, this.programId);
  }

  getProposalPDA(market: PublicKey, nonce: BN): [PublicKey, number] {
    return getProposalPDA(market, nonce, this.programId);
  }
}
