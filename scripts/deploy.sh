#!/usr/bin/env bash
# scripts/deploy.sh
# Deploy SimPredict to the specified cluster

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info()  { echo -e "${BLUE}[INFO]${NC}  $*"; }
log_ok()    { echo -e "${GREEN}[OK]${NC}    $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC}  $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*" >&2; }

# -----------------------------------------------------------------------
# Usage
# -----------------------------------------------------------------------
usage() {
  cat <<EOF
Usage: $(basename "$0") [OPTIONS]

Deploy SimPredict to a Solana cluster.

Options:
  -c, --cluster CLUSTER   Target cluster: localnet|devnet|mainnet (default: devnet)
  -k, --keypair PATH      Path to deployer keypair (default: ~/.config/solana/id.json)
  -s, --skip-build        Skip anchor build step
  -p, --skip-program      Skip program deployment (infra only)
  -i, --initialize        Run protocol initialization after deploy
  -h, --help              Show this help

Examples:
  $(basename "$0") --cluster devnet
  $(basename "$0") --cluster mainnet --keypair /secure/deployer.json --initialize
EOF
}

# -----------------------------------------------------------------------
# Parse arguments
# -----------------------------------------------------------------------
CLUSTER="devnet"
KEYPAIR="${HOME}/.config/solana/id.json"
SKIP_BUILD=false
SKIP_PROGRAM=false
INITIALIZE=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    -c|--cluster)
      CLUSTER="$2"; shift 2 ;;
    -k|--keypair)
      KEYPAIR="$2"; shift 2 ;;
    -s|--skip-build)
      SKIP_BUILD=true; shift ;;
    -p|--skip-program)
      SKIP_PROGRAM=true; shift ;;
    -i|--initialize)
      INITIALIZE=true; shift ;;
    -h|--help)
      usage; exit 0 ;;
    *)
      log_error "Unknown option: $1"; usage; exit 1 ;;
  esac
done

# -----------------------------------------------------------------------
# Validation
# -----------------------------------------------------------------------

log_info "Starting SimPredict deployment to ${CLUSTER}"

if [[ "$CLUSTER" == "mainnet" || "$CLUSTER" == "mainnet-beta" ]]; then
  CLUSTER="mainnet-beta"
  log_warn "MAINNET DEPLOYMENT - This will cost real SOL!"
  echo -n "Type 'MAINNET' to confirm: "
  read -r CONFIRM
  if [[ "$CONFIRM" != "MAINNET" ]]; then
    log_error "Aborted"
    exit 1
  fi
fi

if [[ ! -f "$KEYPAIR" ]]; then
  log_error "Keypair not found: $KEYPAIR"
  exit 1
fi

# Check prerequisites
for cmd in anchor solana node; do
  if ! command -v "$cmd" &>/dev/null; then
    log_error "Required command not found: $cmd"
    exit 1
  fi
done

log_ok "Prerequisites check passed"

# -----------------------------------------------------------------------
# Build
# -----------------------------------------------------------------------

if [[ "$SKIP_BUILD" == "false" ]]; then
  log_info "Building Anchor program..."
  anchor build
  log_ok "Build complete"
fi

# -----------------------------------------------------------------------
# Deploy Program
# -----------------------------------------------------------------------

if [[ "$SKIP_PROGRAM" == "false" ]]; then
  log_info "Deploying to ${CLUSTER}..."

  solana config set --url "$CLUSTER" --keypair "$KEYPAIR"

  # Check balance
  BALANCE=$(solana balance --lamports | awk '{print $1}')
  log_info "Deployer balance: $(echo "scale=4; $BALANCE / 1000000000" | bc) SOL"

  if [[ "$CLUSTER" != "localnet" && "$BALANCE" -lt 1000000000 ]]; then
    log_error "Insufficient SOL for deployment (need at least 1 SOL)"
    exit 1
  fi

  anchor deploy --provider.cluster "$CLUSTER" --provider.wallet "$KEYPAIR"
  log_ok "Program deployed"

  # Get program ID
  PROGRAM_ID=$(anchor keys list | grep simpredict | awk '{print $2}')
  log_info "Program ID: ${PROGRAM_ID}"

  # Upload IDL
  log_info "Uploading IDL..."
  anchor idl init \
    --filepath target/idl/simpredict.json \
    --provider.cluster "$CLUSTER" \
    "$PROGRAM_ID" 2>/dev/null || \
  anchor idl upgrade \
    --filepath target/idl/simpredict.json \
    --provider.cluster "$CLUSTER" \
    "$PROGRAM_ID"

  log_ok "IDL uploaded"
fi

# -----------------------------------------------------------------------
# Initialize Protocol
# -----------------------------------------------------------------------

if [[ "$INITIALIZE" == "true" ]]; then
  log_info "Initializing protocol..."

  if [[ -f "scripts/initialize-protocol.ts" ]]; then
    npx ts-node scripts/initialize-protocol.ts \
      --cluster "$CLUSTER" \
      --keypair "$KEYPAIR"
    log_ok "Protocol initialized"
  else
    log_warn "initialize-protocol.ts not found, skipping"
  fi
fi

# -----------------------------------------------------------------------
# Done
# -----------------------------------------------------------------------

log_ok "Deployment complete!"
echo ""
echo "Next steps:"
echo "  1. Update NEXT_PUBLIC_PROGRAM_ID in app/.env.local"
echo "  2. Run: make indexer-dev"
echo "  3. Run: make app-dev"
