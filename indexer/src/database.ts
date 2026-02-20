// indexer/src/database.ts
// PostgreSQL + TimescaleDB database layer

import { Pool, PoolClient, QueryResult } from 'pg';
import { createLogger } from './logger';

const logger = createLogger('database');

export class Database {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: parseInt(process.env.DB_POOL_MAX || '20'),
      idleTimeoutMillis: parseInt(process.env.DB_POOL_IDLE_TIMEOUT || '30000'),
      connectionTimeoutMillis: 10000,
      ssl: process.env.NODE_ENV === 'production'
        ? { rejectUnauthorized: false }
        : false,
    });

    this.pool.on('error', (err) => {
      logger.error('Unexpected pool error', { error: err.message });
    });
  }

  async connect(): Promise<void> {
    const client = await this.pool.connect();
    client.release();
    logger.info('Database pool initialized');
  }

  async disconnect(): Promise<void> {
    await this.pool.end();
    logger.info('Database pool closed');
  }

  async runMigrations(): Promise<void> {
    // Migrations are handled by the migration runner script
    // This just validates the connection
    await this.query('SELECT 1');
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    const start = Date.now();
    try {
      const result = await this.pool.query<T>(sql, params);
      const duration = Date.now() - start;
      if (duration > 1000) {
        logger.warn('Slow query detected', { sql: sql.slice(0, 100), duration });
      }
      return result;
    } catch (err) {
      logger.error('Query error', { sql: sql.slice(0, 100), error: err });
      throw err;
    }
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // -----------------------------------------------------------------------
  // Processed Transactions
  // -----------------------------------------------------------------------

  async isTransactionProcessed(signature: string): Promise<boolean> {
    const result = await this.query(
      'SELECT 1 FROM processed_transactions WHERE signature = $1',
      [signature]
    );
    return result.rowCount !== null && result.rowCount > 0;
  }

  async markTransactionProcessed(signature: string): Promise<void> {
    await this.query(
      `INSERT INTO processed_transactions (signature, processed_at)
       VALUES ($1, NOW())
       ON CONFLICT (signature) DO NOTHING`,
      [signature]
    );
  }

  async getLastProcessedSignature(): Promise<string | null> {
    const result = await this.query<{ signature: string }>(
      'SELECT signature FROM processed_transactions ORDER BY processed_at DESC LIMIT 1'
    );
    return result.rows[0]?.signature ?? null;
  }

  // -----------------------------------------------------------------------
  // Markets
  // -----------------------------------------------------------------------

  async upsertMarket(market: MarketRecord): Promise<void> {
    await this.query(
      `INSERT INTO markets (
        pubkey, market_id, creator, name, description, resolution_type,
        status, winning_outcome, expiry_ts, lmsr_b, q_yes, q_no,
        total_collateral, total_volume, trade_count, creator_fee_bps,
        protocol_fee_bps, oracle_feed, strike_price, last_yes_price,
        last_trade_ts, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,NOW())
      ON CONFLICT (pubkey) DO UPDATE SET
        status = EXCLUDED.status,
        winning_outcome = EXCLUDED.winning_outcome,
        q_yes = EXCLUDED.q_yes,
        q_no = EXCLUDED.q_no,
        total_collateral = EXCLUDED.total_collateral,
        total_volume = EXCLUDED.total_volume,
        trade_count = EXCLUDED.trade_count,
        last_yes_price = EXCLUDED.last_yes_price,
        last_trade_ts = EXCLUDED.last_trade_ts,
        updated_at = NOW()`,
      [
        market.pubkey, market.marketId, market.creator, market.name,
        market.description, market.resolutionType, market.status,
        market.winningOutcome, market.expiryTs, market.lmsrB,
        market.qYes, market.qNo, market.totalCollateral,
        market.totalVolume, market.tradeCount, market.creatorFeeBps,
        market.protocolFeeBps, market.oracleFeed, market.strikePrice,
        market.lastYesPrice, market.lastTradeTs, new Date(),
      ]
    );
  }

  async getMarkets(status?: string, limit = 50, offset = 0): Promise<MarketRecord[]> {
    const whereClause = status && status !== 'all' ? 'WHERE status = $1' : '';
    const params: unknown[] = status && status !== 'all' ? [status, limit, offset] : [limit, offset];
    const limitOffset = status && status !== 'all'
      ? 'LIMIT $2 OFFSET $3'
      : 'LIMIT $1 OFFSET $2';

    const result = await this.query<MarketRecord>(
      `SELECT * FROM markets ${whereClause} ORDER BY total_volume DESC ${limitOffset}`,
      params
    );
    return result.rows;
  }

  async getMarket(pubkey: string): Promise<MarketRecord | null> {
    const result = await this.query<MarketRecord>(
      'SELECT * FROM markets WHERE pubkey = $1',
      [pubkey]
    );
    return result.rows[0] ?? null;
  }

  // -----------------------------------------------------------------------
  // Events
  // -----------------------------------------------------------------------

  async insertMarketCreatedEvent(
    signature: string,
    data: Record<string, unknown>,
    timestamp: number
  ): Promise<void> {
    await this.query(
      `INSERT INTO events (signature, event_type, data, block_time)
       VALUES ($1, 'MARKET_CREATED', $2, to_timestamp($3))
       ON CONFLICT (signature, event_type) DO NOTHING`,
      [signature, JSON.stringify(data), timestamp]
    );
  }

  async insertTradeEvent(
    signature: string,
    data: Record<string, unknown>,
    timestamp: number
  ): Promise<void> {
    await this.withTransaction(async (client) => {
      // Insert event
      await client.query(
        `INSERT INTO events (signature, event_type, data, block_time)
         VALUES ($1, 'SHARES_BOUGHT', $2, to_timestamp($3))
         ON CONFLICT (signature, event_type) DO NOTHING`,
        [signature, JSON.stringify(data), timestamp]
      );

      // Insert into trades table
      const d = data as Record<string, string | number>;
      await client.query(
        `INSERT INTO trades (
          signature, market, trader, outcome, shares_amount,
          cost_lamports, fee_lamports, yes_price_after, no_price_after, block_time
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,to_timestamp($10))
        ON CONFLICT (signature) DO NOTHING`,
        [
          signature,
          d['market'] ?? '',
          d['buyer'] ?? d['trader'] ?? '',
          d['outcome'] ?? 0,
          d['shares_amount'] ?? 0,
          d['cost_lamports'] ?? 0,
          d['fee_lamports'] ?? 0,
          d['yes_price_after'] ?? 500000,
          d['no_price_after'] ?? 500000,
          timestamp,
        ]
      );
    });
  }

  async updateMarketResolution(
    signature: string,
    data: Record<string, unknown>,
    timestamp: number
  ): Promise<void> {
    const d = data as Record<string, string | number>;
    await this.withTransaction(async (client) => {
      await client.query(
        `UPDATE markets
         SET status = 'Resolved',
             winning_outcome = $2,
             updated_at = NOW()
         WHERE pubkey = $1`,
        [d['market'] ?? '', d['winning_outcome'] ?? 255]
      );

      await client.query(
        `INSERT INTO events (signature, event_type, data, block_time)
         VALUES ($1, 'MARKET_RESOLVED', $2, to_timestamp($3))
         ON CONFLICT (signature, event_type) DO NOTHING`,
        [signature, JSON.stringify(data), timestamp]
      );
    });
  }

  async insertRedemptionEvent(
    signature: string,
    data: Record<string, unknown>,
    timestamp: number
  ): Promise<void> {
    await this.query(
      `INSERT INTO events (signature, event_type, data, block_time)
       VALUES ($1, 'SHARES_REDEEMED', $2, to_timestamp($3))
       ON CONFLICT (signature, event_type) DO NOTHING`,
      [signature, JSON.stringify(data), timestamp]
    );
  }

  // -----------------------------------------------------------------------
  // Trades
  // -----------------------------------------------------------------------

  async getMarketTrades(
    marketPubkey: string,
    limit = 50
  ): Promise<TradeRecord[]> {
    const result = await this.query<TradeRecord>(
      `SELECT * FROM trades WHERE market = $1
       ORDER BY block_time DESC LIMIT $2`,
      [marketPubkey, limit]
    );
    return result.rows;
  }

  async getMarketStats(marketPubkey: string): Promise<MarketStatsRecord> {
    const result = await this.query<MarketStatsRecord>(
      `SELECT
        m.pubkey as market_id,
        COALESCE(SUM(CASE WHEN t.block_time > NOW() - INTERVAL '24 hours' THEN t.cost_lamports ELSE 0 END), 0) as volume_24h,
        COALESCE(SUM(CASE WHEN t.block_time > NOW() - INTERVAL '7 days' THEN t.cost_lamports ELSE 0 END), 0) as volume_7d,
        COUNT(CASE WHEN t.block_time > NOW() - INTERVAL '24 hours' THEN 1 END) as trade_count_24h,
        COUNT(DISTINCT t.trader) as unique_traders,
        m.last_yes_price as current_yes_price
       FROM markets m
       LEFT JOIN trades t ON t.market = m.pubkey
       WHERE m.pubkey = $1
       GROUP BY m.pubkey, m.last_yes_price`,
      [marketPubkey]
    );
    return result.rows[0];
  }

  async getPriceHistory(
    marketPubkey: string,
    interval: string
  ): Promise<PricePoint[]> {
    const bucketSize = this.intervalToBucket(interval);
    const since = this.intervalToSince(interval);

    const result = await this.query<PricePoint>(
      `SELECT
        time_bucket($1::interval, block_time) AS timestamp,
        AVG(yes_price_after) AS yes_price,
        AVG(no_price_after) AS no_price,
        SUM(cost_lamports) AS volume
       FROM trades
       WHERE market = $2 AND block_time > NOW() - $3::interval
       GROUP BY 1
       ORDER BY 1 ASC`,
      [bucketSize, marketPubkey, since]
    );
    return result.rows;
  }

  // -----------------------------------------------------------------------
  // Positions
  // -----------------------------------------------------------------------

  async getUserPosition(
    marketPubkey: string,
    userPubkey: string
  ): Promise<PositionRecord | null> {
    const result = await this.query<PositionRecord>(
      `SELECT * FROM positions WHERE market = $1 AND "user" = $2`,
      [marketPubkey, userPubkey]
    );
    return result.rows[0] ?? null;
  }

  async getUserPositions(userPubkey: string): Promise<PositionRecord[]> {
    const result = await this.query<PositionRecord>(
      `SELECT p.*, m.name as market_name, m.status as market_status,
              m.winning_outcome, m.last_yes_price
       FROM positions p
       JOIN markets m ON m.pubkey = p.market
       WHERE p.user = $1
       ORDER BY p.last_trade_ts DESC`,
      [userPubkey]
    );
    return result.rows;
  }

  // -----------------------------------------------------------------------
  // Risk Monitoring
  // -----------------------------------------------------------------------

  async getMarketsWithHighExposure(thresholdLamports: bigint): Promise<MarketRecord[]> {
    const result = await this.query<MarketRecord>(
      `SELECT * FROM markets
       WHERE status = 'Active' AND total_collateral > $1
       ORDER BY total_collateral DESC`,
      [thresholdLamports.toString()]
    );
    return result.rows;
  }

  // -----------------------------------------------------------------------
  // Private Helpers
  // -----------------------------------------------------------------------

  private intervalToBucket(interval: string): string {
    const map: Record<string, string> = {
      '1H': '5 minutes',
      '6H': '30 minutes',
      '1D': '1 hour',
      '7D': '6 hours',
      '30D': '1 day',
    };
    return map[interval] ?? '1 hour';
  }

  private intervalToSince(interval: string): string {
    const map: Record<string, string> = {
      '1H': '1 hour',
      '6H': '6 hours',
      '1D': '24 hours',
      '7D': '7 days',
      '30D': '30 days',
    };
    return map[interval] ?? '24 hours';
  }
}

// -----------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------

export interface MarketRecord {
  pubkey: string;
  marketId: string;
  creator: string;
  name: string;
  description: string;
  resolutionType: string;
  status: string;
  winningOutcome: number;
  expiryTs: number;
  lmsrB: string;
  qYes: string;
  qNo: string;
  totalCollateral: string;
  totalVolume: string;
  tradeCount: number;
  creatorFeeBps: number;
  protocolFeeBps: number;
  oracleFeed: string;
  strikePrice: string;
  lastYesPrice: number;
  lastTradeTs: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TradeRecord {
  signature: string;
  market: string;
  trader: string;
  outcome: number;
  sharesAmount: string;
  costLamports: string;
  feeLamports: string;
  yesPriceAfter: number;
  noPriceAfter: number;
  blockTime: Date;
}

export interface PositionRecord {
  market: string;
  user: string;
  yesShares: string;
  noShares: string;
  totalCostYes: string;
  totalCostNo: string;
  tradeCount: number;
  redeemed: boolean;
  firstTradeTs: Date;
  lastTradeTs: Date;
}

export interface MarketStatsRecord {
  marketId: string;
  volume24h: string;
  volume7d: string;
  tradeCount24h: number;
  uniqueTraders: number;
  currentYesPrice: number;
}

export interface PricePoint {
  timestamp: number;
  yesPrice: number;
  noPrice: number;
  volume: string;
}
