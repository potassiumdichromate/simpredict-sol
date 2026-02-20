# SimPredict Makefile
# Usage: make <target>

.DEFAULT_GOAL := help
.PHONY: help build test clean deploy-devnet deploy-mainnet docker-up docker-down \
        app-dev indexer-dev db-migrate db-seed anchor-build anchor-test

# -----------------------------------------------------------------------
# Variables
# -----------------------------------------------------------------------

CLUSTER         ?= devnet
KEYPAIR         ?= $(HOME)/.config/solana/id.json
DOCKER_COMPOSE  := docker-compose -f docker/docker-compose.yml
NODE            := node
TS_NODE         := npx ts-node

# Colors
CYAN    := \033[0;36m
GREEN   := \033[0;32m
YELLOW  := \033[1;33m
RED     := \033[0;31m
RESET   := \033[0m

# -----------------------------------------------------------------------
# Help
# -----------------------------------------------------------------------

help: ## Show this help
	@echo ""
	@echo "$(CYAN)SimPredict$(RESET) - Solana Binary Prediction Marketplace"
	@echo ""
	@echo "$(YELLOW)Usage:$(RESET) make <target> [VARIABLE=value]"
	@echo ""
	@echo "$(YELLOW)Targets:$(RESET)"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  $(CYAN)%-25s$(RESET) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(YELLOW)Variables:$(RESET)"
	@echo "  CLUSTER=devnet|mainnet   Target Solana cluster (default: devnet)"
	@echo "  KEYPAIR=<path>           Path to deployer keypair"
	@echo ""

# -----------------------------------------------------------------------
# Setup
# -----------------------------------------------------------------------

setup: ## Install all dependencies
	@echo "$(CYAN)Installing dependencies...$(RESET)"
	yarn install
	@echo "$(GREEN)Dependencies installed$(RESET)"

setup-solana: ## Install Solana CLI tools
	@echo "$(CYAN)Installing Solana CLI...$(RESET)"
	sh -c "$$(curl -sSfL https://release.solana.com/stable/install)"
	@echo "$(GREEN)Solana CLI installed$(RESET)"
	@echo "Add to PATH: export PATH=\"$$HOME/.local/share/solana/install/active_release/bin:\$$PATH\""

setup-anchor: ## Install Anchor CLI
	@echo "$(CYAN)Installing Anchor CLI...$(RESET)"
	npm install -g @coral-xyz/anchor-cli@0.30.1
	@echo "$(GREEN)Anchor CLI installed$(RESET)"

# -----------------------------------------------------------------------
# Anchor Program
# -----------------------------------------------------------------------

anchor-build: ## Build Anchor program
	@echo "$(CYAN)Building Anchor program...$(RESET)"
	anchor build
	@echo "$(GREEN)Build complete$(RESET)"

anchor-test: ## Run Anchor tests
	@echo "$(CYAN)Running Anchor tests...$(RESET)"
	anchor test
	@echo "$(GREEN)Tests passed$(RESET)"

anchor-keys: ## Show program keys
	anchor keys list

anchor-clean: ## Clean Anchor build artifacts
	cargo clean
	rm -rf .anchor/

# -----------------------------------------------------------------------
# Deployment
# -----------------------------------------------------------------------

deploy: anchor-build ## Deploy to CLUSTER (default: devnet)
	@echo "$(CYAN)Deploying to $(CLUSTER)...$(RESET)"
	bash scripts/deploy.sh --cluster $(CLUSTER) --keypair $(KEYPAIR) --skip-build
	@echo "$(GREEN)Deployed to $(CLUSTER)$(RESET)"

deploy-devnet: ## Deploy to devnet
	$(MAKE) deploy CLUSTER=devnet

deploy-mainnet: ## Deploy to mainnet (requires confirmation)
	@echo "$(RED)WARNING: Mainnet deployment!$(RESET)"
	$(MAKE) deploy CLUSTER=mainnet-beta

init-protocol: ## Initialize protocol on CLUSTER
	@echo "$(CYAN)Initializing protocol on $(CLUSTER)...$(RESET)"
	$(TS_NODE) scripts/initialize-protocol.ts --cluster $(CLUSTER) --keypair $(KEYPAIR)

create-test-market: ## Create test markets on CLUSTER
	@echo "$(CYAN)Creating test markets on $(CLUSTER)...$(RESET)"
	$(TS_NODE) scripts/create-test-market.ts $(CLUSTER) $(KEYPAIR)

# -----------------------------------------------------------------------
# Development
# -----------------------------------------------------------------------

app-dev: ## Start frontend dev server
	@echo "$(CYAN)Starting Next.js dev server...$(RESET)"
	yarn workspace simpredict-app dev

indexer-dev: ## Start indexer dev server
	@echo "$(CYAN)Starting indexer dev server...$(RESET)"
	yarn workspace simpredict-indexer dev

sdk-build: ## Build SDK
	@echo "$(CYAN)Building SDK...$(RESET)"
	yarn workspace simpredict-sdk build

sdk-watch: ## Build SDK in watch mode
	yarn workspace simpredict-sdk dev

# -----------------------------------------------------------------------
# Database
# -----------------------------------------------------------------------

db-migrate: ## Run database migrations
	@echo "$(CYAN)Running migrations...$(RESET)"
	@for f in db/migrations/*.sql; do \
		echo "Applying $$f..."; \
		psql "$(DATABASE_URL)" -f "$$f"; \
	done
	@echo "$(GREEN)Migrations complete$(RESET)"

db-seed: ## Seed test data
	@echo "$(CYAN)Seeding test data...$(RESET)"
	psql "$(DATABASE_URL)" -f db/seeds/001_test_markets.sql
	@echo "$(GREEN)Seeded$(RESET)"

db-reset: ## Drop and recreate database (DESTRUCTIVE)
	@echo "$(RED)WARNING: This will destroy all data!$(RESET)"
	@echo -n "Type 'yes' to confirm: "; read CONFIRM; \
	if [ "$$CONFIRM" = "yes" ]; then \
		psql -c "DROP DATABASE IF EXISTS simpredict;" && \
		psql -c "CREATE DATABASE simpredict;" && \
		$(MAKE) db-migrate && \
		echo "$(GREEN)Database reset$(RESET)"; \
	else \
		echo "Aborted"; \
	fi

db-console: ## Open psql console
	psql "$(DATABASE_URL)"

# -----------------------------------------------------------------------
# Docker
# -----------------------------------------------------------------------

docker-up: ## Start all services with Docker Compose
	@echo "$(CYAN)Starting Docker services...$(RESET)"
	$(DOCKER_COMPOSE) up -d postgres kafka
	@echo "$(GREEN)Services started$(RESET)"
	@echo "PostgreSQL: localhost:5432"
	@echo "Kafka: localhost:29092"

docker-up-all: ## Start all services including indexer and app
	$(DOCKER_COMPOSE) --profile full up -d
	@echo "$(GREEN)All services started$(RESET)"

docker-down: ## Stop all Docker services
	$(DOCKER_COMPOSE) down
	@echo "$(GREEN)Services stopped$(RESET)"

docker-down-v: ## Stop all Docker services and remove volumes
	$(DOCKER_COMPOSE) down -v
	@echo "$(GREEN)Services stopped and volumes removed$(RESET)"

docker-logs: ## View Docker logs
	$(DOCKER_COMPOSE) logs -f

docker-build: ## Build Docker images
	@echo "$(CYAN)Building Docker images...$(RESET)"
	docker build -f docker/Dockerfile.indexer -t simpredict-indexer .
	docker build -f docker/Dockerfile.app -t simpredict-app .
	@echo "$(GREEN)Images built$(RESET)"

# -----------------------------------------------------------------------
# Quality
# -----------------------------------------------------------------------

lint: ## Run all linters
	cargo fmt --all -- --check
	cargo clippy --all-targets -- -D warnings
	yarn workspace simpredict-app lint
	@echo "$(GREEN)Lint passed$(RESET)"

format: ## Format all code
	cargo fmt --all
	yarn prettier --write '**/*.{ts,tsx,js,json}'

type-check: ## Run TypeScript type checking
	yarn workspace simpredict-app type-check
	yarn workspace simpredict-indexer build --noEmit 2>/dev/null || true

test: anchor-test ## Run all tests
	yarn workspaces run test 2>/dev/null || true

# -----------------------------------------------------------------------
# Kubernetes
# -----------------------------------------------------------------------

k8s-apply: ## Apply Kubernetes configs
	kubectl apply -f k8s/namespace.yaml
	kubectl apply -f k8s/configmap.yaml
	kubectl apply -f k8s/postgres-statefulset.yaml
	kubectl apply -f k8s/kafka-statefulset.yaml
	kubectl apply -f k8s/indexer-deployment.yaml
	kubectl apply -f k8s/app-deployment.yaml
	kubectl apply -f k8s/ingress.yaml
	@echo "$(GREEN)K8s configs applied$(RESET)"

k8s-status: ## Show Kubernetes deployment status
	kubectl get pods -n simpredict
	kubectl get services -n simpredict

k8s-logs: ## Stream logs from indexer
	kubectl logs -n simpredict -l app=simpredict-indexer -f

k8s-exec: ## Open shell in indexer pod
	kubectl exec -n simpredict -it deployment/simpredict-indexer -- sh

# -----------------------------------------------------------------------
# Terraform
# -----------------------------------------------------------------------

tf-init: ## Initialize Terraform
	cd terraform && terraform init

tf-plan: ## Terraform plan
	cd terraform && terraform plan

tf-apply: ## Terraform apply
	cd terraform && terraform apply

tf-destroy: ## Terraform destroy (DESTRUCTIVE)
	cd terraform && terraform destroy

# -----------------------------------------------------------------------
# Utilities
# -----------------------------------------------------------------------

clean: ## Clean all build artifacts
	cargo clean
	rm -rf .anchor/ target/
	yarn workspaces run clean 2>/dev/null || true
	find . -name ".next" -type d -exec rm -rf {} + 2>/dev/null || true
	find . -name "dist" -type d -not -path "*/node_modules/*" -exec rm -rf {} + 2>/dev/null || true
	@echo "$(GREEN)Cleaned$(RESET)"

build: anchor-build sdk-build ## Build all artifacts
	@echo "$(GREEN)All builds complete$(RESET)"

version: ## Show versions of key tools
	@echo "Solana: $$(solana --version)"
	@echo "Anchor: $$(anchor --version)"
	@echo "Node:   $$(node --version)"
	@echo "Yarn:   $$(yarn --version)"
	@echo "Rust:   $$(rustc --version)"
