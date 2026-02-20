-- db/migrations/003_indexes.sql
-- Performance indexes

BEGIN;

-- -----------------------------------------------------------------------
-- Markets
-- -----------------------------------------------------------------------

-- Primary access patterns
CREATE INDEX IF NOT EXISTS idx_markets_status
    ON markets (status, total_volume DESC);

CREATE INDEX IF NOT EXISTS idx_markets_creator
    ON markets (creator);

CREATE INDEX IF NOT EXISTS idx_markets_expiry
    ON markets (expiry_ts)
    WHERE status = 'Active';

CREATE INDEX IF NOT EXISTS idx_markets_resolution_type
    ON markets (resolution_type, status);

-- Full-text search on market name and description
CREATE INDEX IF NOT EXISTS idx_markets_name_trgm
    ON markets USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_markets_desc_trgm
    ON markets USING gin (description gin_trgm_ops);

-- -----------------------------------------------------------------------
-- Trades
-- -----------------------------------------------------------------------

-- Per-market trade history (most common query)
CREATE INDEX IF NOT EXISTS idx_trades_market_time
    ON trades (market, block_time DESC);

-- Per-trader history
CREATE INDEX IF NOT EXISTS idx_trades_trader
    ON trades (trader, block_time DESC);

-- Volume analytics
CREATE INDEX IF NOT EXISTS idx_trades_block_time
    ON trades (block_time DESC);

-- Outcome filtering
CREATE INDEX IF NOT EXISTS idx_trades_outcome
    ON trades (market, outcome, block_time DESC);

-- -----------------------------------------------------------------------
-- Positions
-- -----------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_positions_user
    ON positions ("user", last_trade_ts DESC);

CREATE INDEX IF NOT EXISTS idx_positions_market
    ON positions (market);

CREATE INDEX IF NOT EXISTS idx_positions_active
    ON positions ("user", market)
    WHERE redeemed = FALSE AND (yes_shares > 0 OR no_shares > 0);

-- -----------------------------------------------------------------------
-- Events
-- -----------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_events_type_time
    ON events (event_type, block_time DESC);

CREATE INDEX IF NOT EXISTS idx_events_data_market
    ON events USING gin (data jsonb_path_ops)
    WHERE event_type IN ('SHARES_BOUGHT', 'MARKET_RESOLVED');

-- -----------------------------------------------------------------------
-- Processed Transactions
-- -----------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_processed_tx_time
    ON processed_transactions (processed_at DESC);

-- -----------------------------------------------------------------------
-- Market price aggregates (TimescaleDB creates its own indexes on bucket)
-- Additional indexes for cross-market analytics
-- -----------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_prices_hourly_market
    ON market_prices_hourly (market, bucket DESC);

CREATE INDEX IF NOT EXISTS idx_prices_daily_market
    ON market_prices_daily (market, bucket DESC);

-- -----------------------------------------------------------------------
-- Statistics Views
-- -----------------------------------------------------------------------

CREATE OR REPLACE VIEW market_summary AS
SELECT
    m.pubkey,
    m.market_id,
    m.name,
    m.status,
    m.resolution_type,
    m.expiry_ts,
    m.last_yes_price,
    (1000000 - m.last_yes_price) AS last_no_price,
    m.total_collateral::TEXT,
    m.total_volume::TEXT,
    m.trade_count,
    m.creator,
    COALESCE(d.volume, 0)::TEXT AS volume_24h,
    COALESCE(d.trade_count, 0) AS trade_count_24h,
    COALESCE(d.unique_traders, 0) AS unique_traders_24h
FROM markets m
LEFT JOIN LATERAL (
    SELECT
        SUM(cost_lamports) AS volume,
        COUNT(*) AS trade_count,
        COUNT(DISTINCT trader) AS unique_traders
    FROM trades
    WHERE market = m.pubkey
      AND block_time > NOW() - INTERVAL '24 hours'
) d ON TRUE;

COMMENT ON VIEW market_summary IS 'Market overview with 24h stats';

COMMIT;
