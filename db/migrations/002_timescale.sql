-- db/migrations/002_timescale.sql
-- TimescaleDB hypertables for time-series data

BEGIN;

-- Enable TimescaleDB extension
CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;

-- Convert trades to hypertable (partitioned by block_time)
SELECT create_hypertable(
    'trades',
    'block_time',
    chunk_time_interval => INTERVAL '1 day',
    if_not_exists => TRUE
);

-- Convert events to hypertable
SELECT create_hypertable(
    'events',
    'block_time',
    chunk_time_interval => INTERVAL '1 week',
    if_not_exists => TRUE,
    migrate_data => TRUE
);

-- -----------------------------------------------------------------------
-- Continuous Aggregates (materialized views refreshed automatically)
-- -----------------------------------------------------------------------

-- Hourly price OHLC per market
CREATE MATERIALIZED VIEW IF NOT EXISTS market_prices_hourly
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 hour', block_time) AS bucket,
    market,
    first(yes_price_after, block_time) AS open_yes,
    MAX(yes_price_after)               AS high_yes,
    MIN(yes_price_after)               AS low_yes,
    last(yes_price_after, block_time)  AS close_yes,
    SUM(cost_lamports)                 AS volume,
    COUNT(*)                           AS trade_count
FROM trades
GROUP BY bucket, market
WITH NO DATA;

-- Refresh policy: update every 30 minutes, covering last 3 hours
SELECT add_continuous_aggregate_policy(
    'market_prices_hourly',
    start_offset => INTERVAL '3 hours',
    end_offset   => INTERVAL '1 minute',
    schedule_interval => INTERVAL '30 minutes',
    if_not_exists => TRUE
);

-- Daily price aggregate
CREATE MATERIALIZED VIEW IF NOT EXISTS market_prices_daily
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 day', block_time) AS bucket,
    market,
    first(yes_price_after, block_time) AS open_yes,
    MAX(yes_price_after)               AS high_yes,
    MIN(yes_price_after)               AS low_yes,
    last(yes_price_after, block_time)  AS close_yes,
    SUM(cost_lamports)                 AS volume,
    COUNT(*)                           AS trade_count,
    COUNT(DISTINCT trader)             AS unique_traders
FROM trades
GROUP BY bucket, market
WITH NO DATA;

SELECT add_continuous_aggregate_policy(
    'market_prices_daily',
    start_offset => INTERVAL '7 days',
    end_offset   => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour',
    if_not_exists => TRUE
);

-- -----------------------------------------------------------------------
-- Retention Policy
-- -----------------------------------------------------------------------

-- Keep raw trades data for 90 days, older data in daily aggregates
SELECT add_retention_policy(
    'trades',
    INTERVAL '90 days',
    if_not_exists => TRUE
);

-- Keep events for 1 year
SELECT add_retention_policy(
    'events',
    INTERVAL '365 days',
    if_not_exists => TRUE
);

-- Keep hourly aggregates for 1 year
SELECT add_retention_policy(
    'market_prices_hourly',
    INTERVAL '365 days',
    if_not_exists => TRUE
);

COMMIT;
