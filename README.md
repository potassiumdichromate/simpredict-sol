# SimPredict

Binary prediction marketplace on Solana. Trade YES/NO outcomes on crypto prices and world events using LMSR-based AMM pricing.

## Architecture

```
simpredict/
├── programs/simpredict/          # Anchor smart contract (Rust)
│   └── src/
│       ├── lib.rs                # Program entry + all instructions
│       ├── state/                # Account state definitions
│       ├── instructions/         # Individual instruction handlers
│       ├── math/                 # Q64.64 fixed-point LMSR math
│       ├── errors.rs             # Error codes
│       ├── events.rs             # On-chain events
│       └── constants.rs          # Protocol constants
├── app/                          # Next.js 14 frontend
├── indexer/                      # Node.js event indexer + REST API
├── sdk/                          # TypeScript SDK
├── db/                           # PostgreSQL + TimescaleDB migrations
├── docker/                       # Docker Compose configs
├── k8s/                          # Kubernetes manifests
├── terraform/                    # AWS infrastructure
└── .github/workflows/            # CI/CD pipelines
```

## Key Features

- **LMSR AMM**: Logarithmic Market Scoring Rule with Q64.64 fixed-point arithmetic (no floating point on-chain)
- **Binary markets**: YES/NO only, settled in native SOL lamports
- **Dual resolution**: Pyth oracle (crypto prices) or multisig committee (political events)
- **Circuit breakers**: Max 30% price move per trade
- **Emergency pause**: Protocol-level and market-level pause mechanisms
- **Dispute window**: 48-hour window before multisig resolutions finalize
- **Geo-blocking**: Middleware to restrict access from regulated jurisdictions
- **TimescaleDB**: Time-series price history with continuous aggregates

## Quick Start

```bash
# Install prerequisites
make setup-solana
make setup-anchor

# Install Node dependencies
make setup

# Build Anchor program
make anchor-build

# Start local services
make docker-up

# Run database migrations
DATABASE_URL=postgresql://simpredict:password@localhost:5432/simpredict make db-migrate

# Seed test data
DATABASE_URL=postgresql://simpredict:password@localhost:5432/simpredict make db-seed

# Deploy to devnet
make deploy-devnet

# Initialize protocol
make init-protocol

# Create test markets
make create-test-market

# Start development servers (two terminals)
make indexer-dev
make app-dev
```

## Environment Setup

Copy and configure environment files:

```bash
cp app/.env.example app/.env.local
cp indexer/.env.example indexer/.env
```

## Deployment

### Devnet (automatic on push to `develop`)
```bash
git push origin develop
```

### Mainnet (requires tag + manual approval)
```bash
git tag v1.0.0
git push origin v1.0.0
```

### Manual deploy
```bash
make deploy CLUSTER=devnet
make init-protocol CLUSTER=devnet
```

## Program Instructions

| Instruction | Description |
|---|---|
| `initialize_protocol` | One-time setup of global state |
| `create_market` | Create a binary prediction market |
| `buy_shares` | Buy YES or NO shares (LMSR pricing) |
| `resolve_oracle` | Resolve via Pyth price oracle |
| `propose_resolution` | Propose outcome (multisig member) |
| `approve_resolution` | Approve proposal (multisig member) |
| `finalize_resolution` | Finalize after dispute window |
| `redeem_shares` | Claim SOL payout after resolution |
| `pause_market` | Pause/unpause a market |
| `pause_protocol` | Emergency protocol pause |
| `collect_market_fees` | Withdraw creator fees |
| `collect_protocol_fees` | Withdraw protocol fees |

## Math

LMSR cost function:

```
C(q_yes, q_no) = b * ln(exp(q_yes/b) + exp(q_no/b))
p_yes = exp(q_yes/b) / (exp(q_yes/b) + exp(q_no/b))
```

All on-chain math uses Q64.64 fixed-point arithmetic with overflow-safe checked operations. No floating point.

## License

MIT
