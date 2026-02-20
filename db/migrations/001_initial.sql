-- db/migrations/001_initial.sql
-- Initial schema for SimPredict

BEGIN;

-- -----------------------------------------------------------------------
-- Extension
-- -----------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For text search

-- -----------------------------------------------------------------------
-- Processed Transactions
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS processed_transactions (
    signature       VARCHAR(128) PRIMARY KEY,
    processed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------
-- Markets
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS markets (
    pubkey              VARCHAR(64) PRIMARY KEY,
    market_id           BIGINT NOT NULL UNIQUE,
    creator             VARCHAR(64) NOT NULL,
    name                TEXT NOT NULL,
    description         TEXT,
    resolution_type     VARCHAR(20) NOT NULL CHECK (resolution_type IN ('OraclePrice', 'Multisig')),
    status              VARCHAR(20) NOT NULL DEFAULT 'Active'
                            CHECK (status IN ('Active', 'Paused', 'Resolved', 'Voided')),
    winning_outcome     SMALLINT CHECK (winning_outcome IN (0, 1, 255)),
    expiry_ts           BIGINT NOT NULL,
    resolved_ts         BIGINT,
    lmsr_b              NUMERIC(30, 0) NOT NULL,
    q_yes               NUMERIC(30, 0) NOT NULL DEFAULT 0,
    q_no                NUMERIC(30, 0) NOT NULL DEFAULT 0,
    total_collateral    NUMERIC(30, 0) NOT NULL DEFAULT 0,
    accumulated_fees    NUMERIC(30, 0) NOT NULL DEFAULT 0,
    total_volume        NUMERIC(30, 0) NOT NULL DEFAULT 0,
    trade_count         BIGINT NOT NULL DEFAULT 0,
    creator_fee_bps     SMALLINT NOT NULL DEFAULT 0,
    protocol_fee_bps    SMALLINT NOT NULL DEFAULT 0,
    oracle_feed         VARCHAR(64),
    price_comparison    VARCHAR(30),
    strike_price        BIGINT,
    resolved_price      BIGINT,
    multisig_threshold  SMALLINT,
    active_proposal     VARCHAR(64),
    last_yes_price      INTEGER NOT NULL DEFAULT 500000, -- in PRICE_PRECISION units (1e6)
    last_trade_ts       BIGINT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN markets.last_yes_price IS 'YES price in PRICE_PRECISION units (1e6 = 100%)';
COMMENT ON COLUMN markets.lmsr_b IS 'LMSR liquidity parameter in lamports';

-- -----------------------------------------------------------------------
-- Trades
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS trades (
    id                  BIGSERIAL,
    signature           VARCHAR(128) NOT NULL UNIQUE,
    market              VARCHAR(64) NOT NULL REFERENCES markets(pubkey),
    trader              VARCHAR(64) NOT NULL,
    outcome             SMALLINT NOT NULL CHECK (outcome IN (0, 1)),
    shares_amount       NUMERIC(30, 0) NOT NULL,
    cost_lamports       NUMERIC(30, 0) NOT NULL,
    fee_lamports        NUMERIC(30, 0) NOT NULL DEFAULT 0,
    yes_price_after     INTEGER NOT NULL,  -- PRICE_PRECISION units
    no_price_after      INTEGER NOT NULL,  -- PRICE_PRECISION units
    block_time          TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE trades IS 'All buy/sell trades on prediction markets';

-- -----------------------------------------------------------------------
-- Positions
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS positions (
    id                  BIGSERIAL PRIMARY KEY,
    market              VARCHAR(64) NOT NULL REFERENCES markets(pubkey),
    "user"              VARCHAR(64) NOT NULL,
    yes_shares          NUMERIC(30, 0) NOT NULL DEFAULT 0,
    no_shares           NUMERIC(30, 0) NOT NULL DEFAULT 0,
    total_cost_yes      NUMERIC(30, 0) NOT NULL DEFAULT 0,
    total_cost_no       NUMERIC(30, 0) NOT NULL DEFAULT 0,
    trade_count         INTEGER NOT NULL DEFAULT 0,
    redeemed            BOOLEAN NOT NULL DEFAULT FALSE,
    first_trade_ts      TIMESTAMPTZ,
    last_trade_ts       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (market, "user")
);

-- -----------------------------------------------------------------------
-- Resolution Proposals
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS resolution_proposals (
    pubkey              VARCHAR(64) PRIMARY KEY,
    market              VARCHAR(64) NOT NULL REFERENCES markets(pubkey),
    proposer            VARCHAR(64) NOT NULL,
    proposed_outcome    SMALLINT NOT NULL CHECK (proposed_outcome IN (0, 1)),
    approval_count      SMALLINT NOT NULL DEFAULT 0,
    threshold           SMALLINT NOT NULL,
    finalized           BOOLEAN NOT NULL DEFAULT FALSE,
    created_ts          BIGINT NOT NULL,
    dispute_window_end_ts BIGINT NOT NULL,
    nonce               BIGINT NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------
-- Events (generic event log)
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS events (
    id                  BIGSERIAL PRIMARY KEY,
    signature           VARCHAR(128) NOT NULL,
    event_type          VARCHAR(50) NOT NULL,
    data                JSONB NOT NULL DEFAULT '{}',
    block_time          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (signature, event_type)
);

-- -----------------------------------------------------------------------
-- Protocol State
-- -----------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS protocol_state (
    id                  INTEGER PRIMARY KEY DEFAULT 1,  -- singleton
    authority           VARCHAR(64),
    fee_vault           VARCHAR(64),
    protocol_fee_bps    SMALLINT,
    market_fee_bps      SMALLINT,
    total_markets       BIGINT DEFAULT 0,
    total_volume        NUMERIC(30, 0) DEFAULT 0,
    total_fees          NUMERIC(30, 0) DEFAULT 0,
    is_paused           BOOLEAN DEFAULT FALSE,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (id = 1)
);

-- -----------------------------------------------------------------------
-- Functions
-- -----------------------------------------------------------------------

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER markets_updated_at
    BEFORE UPDATE ON markets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER positions_updated_at
    BEFORE UPDATE ON positions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

COMMIT;
