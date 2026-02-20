// indexer/src/risk-monitor.ts
// Risk monitoring: tracks unusual activity, large exposures, and circuit breakers

import { Database } from './database';
import { KafkaService, KafkaTopic } from './kafka';
import { createLogger } from './logger';

const logger = createLogger('risk-monitor');

const LAMPORTS_PER_SOL = 1_000_000_000n;

// Risk thresholds
const HIGH_EXPOSURE_THRESHOLD = 10_000n * LAMPORTS_PER_SOL;   // 10,000 SOL
const VOLUME_SPIKE_THRESHOLD = 1_000n * LAMPORTS_PER_SOL;      // 1,000 SOL in 1 min
const PRICE_MANIPULATION_BPS = 2000;                            // 20% price move
const MONITOR_INTERVAL_MS = 30_000;                             // Check every 30s

export interface RiskAlert {
  type: 'HIGH_EXPOSURE' | 'VOLUME_SPIKE' | 'PRICE_MANIPULATION' | 'CIRCUIT_BREAKER';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  market?: string;
  description: string;
  data: Record<string, unknown>;
  timestamp: number;
}

export class RiskMonitor {
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning = false;
  private previousYesPrices: Map<string, number> = new Map();

  constructor(
    private readonly db: Database,
    private readonly kafka: KafkaService
  ) {}

  async start(): Promise<void> {
    this.isRunning = true;
    this.intervalId = setInterval(() => {
      this.runChecks().catch((err) => {
        logger.error('Risk monitor check failed', { error: err });
      });
    }, MONITOR_INTERVAL_MS);

    logger.info('Risk monitor started', { intervalMs: MONITOR_INTERVAL_MS });
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    logger.info('Risk monitor stopped');
  }

  private async runChecks(): Promise<void> {
    if (!this.isRunning) return;

    await Promise.all([
      this.checkHighExposure(),
      this.checkPriceManipulation(),
    ]);
  }

  private async checkHighExposure(): Promise<void> {
    try {
      const markets = await this.db.getMarketsWithHighExposure(HIGH_EXPOSURE_THRESHOLD);

      for (const market of markets) {
        const collateral = BigInt(market.totalCollateral);
        if (collateral > HIGH_EXPOSURE_THRESHOLD) {
          const severity = collateral > HIGH_EXPOSURE_THRESHOLD * 5n ? 'CRITICAL' : 'HIGH';
          await this.emitAlert({
            type: 'HIGH_EXPOSURE',
            severity,
            market: market.pubkey,
            description: `Market has ${Number(collateral / LAMPORTS_PER_SOL)} SOL locked`,
            data: {
              market: market.pubkey,
              totalCollateral: market.totalCollateral,
              thresholdSOL: Number(HIGH_EXPOSURE_THRESHOLD / LAMPORTS_PER_SOL),
            },
            timestamp: Math.floor(Date.now() / 1000),
          });
        }
      }
    } catch (err) {
      logger.error('High exposure check failed', { error: err });
    }
  }

  private async checkPriceManipulation(): Promise<void> {
    try {
      const markets = await this.db.getMarkets('Active', 100);

      for (const market of markets) {
        const currentPrice = market.lastYesPrice;
        const previousPrice = this.previousYesPrices.get(market.pubkey);

        if (previousPrice !== undefined) {
          const diff = Math.abs(currentPrice - previousPrice);
          const moveBps = Math.round((diff / previousPrice) * 10_000);

          if (moveBps > PRICE_MANIPULATION_BPS) {
            await this.emitAlert({
              type: 'PRICE_MANIPULATION',
              severity: moveBps > 5000 ? 'CRITICAL' : 'HIGH',
              market: market.pubkey,
              description: `Price moved ${(moveBps / 100).toFixed(1)}% in 30 seconds`,
              data: {
                market: market.pubkey,
                previousPrice,
                currentPrice,
                moveBps,
              },
              timestamp: Math.floor(Date.now() / 1000),
            });
          }
        }

        this.previousYesPrices.set(market.pubkey, currentPrice);
      }
    } catch (err) {
      logger.error('Price manipulation check failed', { error: err });
    }
  }

  private async emitAlert(alert: RiskAlert): Promise<void> {
    logger.warn('RISK ALERT', {
      type: alert.type,
      severity: alert.severity,
      market: alert.market,
      description: alert.description,
    });

    await this.kafka.publish(KafkaTopic.RiskAlerts, {
      type: `RISK_${alert.type}`,
      data: alert as unknown as Record<string, unknown>,
      timestamp: alert.timestamp,
    });
  }
}
