// indexer/src/api.ts
// Express REST API for the frontend to consume

import express, { Request, Response, NextFunction } from 'express';
import { Database } from './database';
import { createLogger } from './logger';

const logger = createLogger('api');

export function createApiServer(db: Database): express.Application {
  const app = express();

  app.use(express.json());
  app.use(cors());
  app.use(requestLogger);

  // -----------------------------------------------------------------------
  // Health
  // -----------------------------------------------------------------------

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'error', message: 'Database unavailable' });
    }
  });

  // -----------------------------------------------------------------------
  // Markets
  // -----------------------------------------------------------------------

  app.get('/api/markets', async (req: Request, res: Response) => {
    try {
      const status = req.query['status'] as string | undefined;
      const limit = Math.min(parseInt(req.query['limit'] as string || '50'), 100);
      const offset = parseInt(req.query['offset'] as string || '0');

      const markets = await db.getMarkets(status, limit, offset);
      res.json(markets);
    } catch (err) {
      handleError(err, res);
    }
  });

  app.get('/api/markets/:pubkey', async (req: Request, res: Response) => {
    try {
      const market = await db.getMarket(req.params['pubkey'] as string);
      if (!market) {
        res.status(404).json({ error: 'Market not found' });
        return;
      }
      res.json(market);
    } catch (err) {
      handleError(err, res);
    }
  });

  app.get('/api/markets/:pubkey/stats', async (req: Request, res: Response) => {
    try {
      const interval = (req.query['interval'] as string) || '1D';
      const stats = await db.getMarketStats(req.params['pubkey'] as string);
      const priceHistory = await db.getPriceHistory(req.params['pubkey'] as string, interval);

      res.json({ ...stats, priceHistory });
    } catch (err) {
      handleError(err, res);
    }
  });

  app.get('/api/markets/:pubkey/trades', async (req: Request, res: Response) => {
    try {
      const limit = Math.min(parseInt(req.query['limit'] as string || '50'), 200);
      const trades = await db.getMarketTrades(req.params['pubkey'] as string, limit);
      res.json(trades);
    } catch (err) {
      handleError(err, res);
    }
  });

  // -----------------------------------------------------------------------
  // Positions
  // -----------------------------------------------------------------------

  app.get('/api/positions/:user', async (req: Request, res: Response) => {
    try {
      const positions = await db.getUserPositions(req.params['user'] as string);
      res.json(positions);
    } catch (err) {
      handleError(err, res);
    }
  });

  app.get('/api/positions/:user/:market', async (req: Request, res: Response) => {
    try {
      const position = await db.getUserPosition(
        req.params['market'] as string,
        req.params['user'] as string
      );
      if (!position) {
        res.status(404).json({ error: 'Position not found' });
        return;
      }
      res.json(position);
    } catch (err) {
      handleError(err, res);
    }
  });

  // -----------------------------------------------------------------------
  // Protocol Stats
  // -----------------------------------------------------------------------

  app.get('/api/stats', async (_req: Request, res: Response) => {
    try {
      const [totalMarkets, activeMarkets, totalVolume] = await Promise.all([
        db.query<{ count: string }>('SELECT COUNT(*) as count FROM markets'),
        db.query<{ count: string }>("SELECT COUNT(*) as count FROM markets WHERE status = 'Active'"),
        db.query<{ sum: string }>('SELECT COALESCE(SUM(total_volume), 0) as sum FROM markets'),
      ]);

      res.json({
        totalMarkets: parseInt(totalMarkets.rows[0]?.count ?? '0'),
        activeMarkets: parseInt(activeMarkets.rows[0]?.count ?? '0'),
        totalVolumeSOL: (BigInt(totalVolume.rows[0]?.sum ?? '0') / 1_000_000_000n).toString(),
      });
    } catch (err) {
      handleError(err, res);
    }
  });

  return app;
}

// -----------------------------------------------------------------------
// Middleware
// -----------------------------------------------------------------------

function cors() {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (_req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }
    next();
  };
}

function requestLogger(req: Request, _res: Response, next: NextFunction) {
  logger.debug(`${req.method} ${req.path}`);
  next();
}

function handleError(err: unknown, res: Response): void {
  logger.error('API error', { error: err });
  res.status(500).json({ error: 'Internal server error' });
}
