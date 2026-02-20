-- db/seeds/001_test_markets.sql
-- Seed data for development/testing

BEGIN;

-- -----------------------------------------------------------------------
-- Test Markets (Devnet)
-- -----------------------------------------------------------------------

INSERT INTO markets (
    pubkey, market_id, creator, name, description,
    resolution_type, status, winning_outcome,
    expiry_ts, lmsr_b, q_yes, q_no,
    total_collateral, total_volume, trade_count,
    creator_fee_bps, protocol_fee_bps,
    oracle_feed, price_comparison, strike_price,
    last_yes_price, last_trade_ts
)
VALUES
    (
        'MKTBTC1111111111111111111111111111111111111',
        1,
        'CREATOR11111111111111111111111111111111111',
        'Will BTC exceed $100,000 by March 31, 2025?',
        'This market resolves YES if the BTC/USD price on Pyth oracle is >= $100,000 at or before March 31, 2025 00:00 UTC.',
        'OraclePrice',
        'Active',
        255,
        1743379200, -- 2025-03-31 00:00 UTC
        1000000000000, -- 1000 SOL in lamports as lmsr_b
        5000000000000, -- 5000 SOL in YES shares
        3000000000000, -- 3000 SOL in NO shares
        1500000000000, -- 1500 SOL total collateral
        750000000000,  -- 750 SOL volume
        1250,
        100, -- 1% creator fee
        200, -- 2% protocol fee
        '4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo', -- BTC/USD devnet
        'GreaterThanOrEqual',
        10000000000000, -- $100,000 * 10^8
        625000, -- 62.5% YES price
        EXTRACT(EPOCH FROM NOW())::BIGINT
    ),
    (
        'MKTETH1111111111111111111111111111111111111',
        2,
        'CREATOR11111111111111111111111111111111111',
        'Will ETH exceed $5,000 by June 30, 2025?',
        'Resolves YES if ETH/USD price on Pyth >= $5,000 at or before June 30, 2025.',
        'OraclePrice',
        'Active',
        255,
        1751241600, -- 2025-06-30 00:00 UTC
        500000000000, -- 500 SOL
        2000000000000,
        3000000000000,
        800000000000,
        200000000000,
        450,
        100,
        200,
        'EdVCmQ9FSPcVe5YySXDPCRmc8aDQLKJ9xvYBMZPie1Vw', -- ETH/USD devnet
        'GreaterThanOrEqual',
        500000000000, -- $5,000 * 10^8
        400000, -- 40% YES price
        EXTRACT(EPOCH FROM NOW())::BIGINT
    ),
    (
        'MKTPOL1111111111111111111111111111111111111',
        3,
        'CREATOR22222222222222222222222222222222222',
        'Will there be a US Federal Reserve rate cut in Q1 2025?',
        'Resolves YES if the Federal Open Market Committee announces a rate cut of >= 25 basis points in January, February, or March 2025. Resolved by multisig committee.',
        'Multisig',
        'Active',
        255,
        1743379200,
        200000000000, -- 200 SOL
        1000000000000,
        1500000000000,
        500000000000,
        150000000000,
        320,
        150,
        200,
        '11111111111111111111111111111111', -- no oracle
        NULL,
        0,
        400000, -- 40% YES
        EXTRACT(EPOCH FROM NOW())::BIGINT
    ),
    (
        'MKTRES1111111111111111111111111111111111111',
        4,
        'CREATOR11111111111111111111111111111111111',
        'Will SOL exceed $300 by end of 2024?',
        'Resolved market - test data.',
        'OraclePrice',
        'Resolved',
        0, -- YES won
        1735689600,
        100000000000,
        800000000000,
        200000000000,
        200000000000,
        180000000000,
        890,
        100,
        200,
        'J83w4HKfqxwcq3BEMMkPFSppX3gqekLyLJBexebFVkix', -- SOL/USD devnet
        'GreaterThanOrEqual',
        30000000000, -- $300 * 10^8
        1000000, -- 100% YES (resolved)
        1735689600
    )
ON CONFLICT (pubkey) DO NOTHING;

-- -----------------------------------------------------------------------
-- Test Trades
-- -----------------------------------------------------------------------

INSERT INTO trades (
    signature, market, trader, outcome,
    shares_amount, cost_lamports, fee_lamports,
    yes_price_after, no_price_after, block_time
)
SELECT
    md5(random()::text || i::text) || md5(random()::text),
    'MKTBTC1111111111111111111111111111111111111',
    'TRADER' || LPAD(((i % 20) + 1)::text, 5, '1'),
    CASE WHEN random() > 0.4 THEN 0 ELSE 1 END,
    (random() * 1000000000 + 100000000)::BIGINT,
    (random() * 500000000 + 50000000)::BIGINT,
    (random() * 10000000)::BIGINT,
    (500000 + (random() * 400000 - 200000))::INTEGER,
    (500000 - (random() * 400000 - 200000))::INTEGER,
    NOW() - (random() * INTERVAL '30 days')
FROM generate_series(1, 200) i
ON CONFLICT (signature) DO NOTHING;

-- Insert trades for ETH market
INSERT INTO trades (
    signature, market, trader, outcome,
    shares_amount, cost_lamports, fee_lamports,
    yes_price_after, no_price_after, block_time
)
SELECT
    md5(random()::text || 'eth' || i::text) || md5(random()::text),
    'MKTETH1111111111111111111111111111111111111',
    'TRADER' || LPAD(((i % 15) + 1)::text, 5, '1'),
    CASE WHEN random() > 0.6 THEN 0 ELSE 1 END,
    (random() * 500000000 + 50000000)::BIGINT,
    (random() * 200000000 + 20000000)::BIGINT,
    (random() * 5000000)::BIGINT,
    (400000 + (random() * 300000 - 150000))::INTEGER,
    (600000 - (random() * 300000 - 150000))::INTEGER,
    NOW() - (random() * INTERVAL '15 days')
FROM generate_series(1, 100) i
ON CONFLICT (signature) DO NOTHING;

-- -----------------------------------------------------------------------
-- Test Positions
-- -----------------------------------------------------------------------

INSERT INTO positions (
    market, "user", yes_shares, no_shares,
    total_cost_yes, total_cost_no, trade_count, redeemed,
    first_trade_ts, last_trade_ts
)
VALUES
    (
        'MKTBTC1111111111111111111111111111111111111',
        'TRADER00001111111111111111111111111111111',
        500000000, 0,
        320000000, 0,
        3, FALSE,
        NOW() - INTERVAL '10 days',
        NOW() - INTERVAL '2 days'
    ),
    (
        'MKTBTC1111111111111111111111111111111111111',
        'TRADER00002222222222222222222222222222222',
        0, 300000000,
        0, 190000000,
        2, FALSE,
        NOW() - INTERVAL '7 days',
        NOW() - INTERVAL '1 day'
    ),
    (
        'MKTRES1111111111111111111111111111111111111',
        'TRADER00001111111111111111111111111111111',
        1000000000, 0,
        650000000, 0,
        5, FALSE,
        NOW() - INTERVAL '60 days',
        NOW() - INTERVAL '30 days'
    )
ON CONFLICT (market, "user") DO NOTHING;

-- -----------------------------------------------------------------------
-- Protocol State
-- -----------------------------------------------------------------------

INSERT INTO protocol_state (
    id, authority, fee_vault, protocol_fee_bps, market_fee_bps,
    total_markets, total_volume, total_fees, is_paused
)
VALUES (
    1,
    'AUTHORITY1111111111111111111111111111111111',
    'FEEVAULT111111111111111111111111111111111111',
    200,
    100,
    4,
    1280000000000,
    38400000000,
    FALSE
)
ON CONFLICT (id) DO UPDATE SET
    total_markets = 4,
    updated_at = NOW();

COMMIT;
