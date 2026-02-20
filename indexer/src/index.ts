// indexer/src/index.ts
// SimPredict Indexer - Main entry point

import 'dotenv/config';
import { createLogger } from './logger';
import { Database } from './database';
import { KafkaService } from './kafka';
import { ProgramListener } from './listener';
import { RiskMonitor } from './risk-monitor';
import { createApiServer } from './api';

const logger = createLogger('main');

async function main(): Promise<void> {
  logger.info('Starting SimPredict Indexer', {
    programId: process.env.PROGRAM_ID,
    rpc: process.env.SOLANA_RPC_URL,
    network: process.env.SOLANA_RPC_URL?.includes('devnet') ? 'devnet' : 'mainnet',
  });

  // Initialize database
  const db = new Database();
  await db.connect();
  logger.info('Database connected');

  // Run pending migrations
  await db.runMigrations();
  logger.info('Migrations applied');

  // Initialize Kafka
  const kafka = new KafkaService();
  await kafka.connect();
  logger.info('Kafka connected');

  // Initialize risk monitor
  const riskMonitor = new RiskMonitor(db, kafka);
  await riskMonitor.start();
  logger.info('Risk monitor started');

  // Initialize program listener (subscribes to on-chain events)
  const listener = new ProgramListener(db, kafka);
  await listener.start();
  logger.info('Program listener started');

  // Start API server
  const apiPort = parseInt(process.env.PORT || '3001', 10);
  const apiServer = createApiServer(db);
  apiServer.listen(apiPort, () => {
    logger.info(`API server listening on port ${apiPort}`);
  });

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    try {
      await listener.stop();
      await riskMonitor.stop();
      await kafka.disconnect();
      await db.disconnect();
      logger.info('Shutdown complete');
      process.exit(0);
    } catch (err) {
      logger.error('Error during shutdown', { error: err });
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.message, stack: err.stack });
    process.exit(1);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason });
    process.exit(1);
  });
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
