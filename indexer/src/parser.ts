// indexer/src/parser.ts
// Parses Anchor events from Solana transaction logs

import { Database } from './database';
import { KafkaService, KafkaTopic } from './kafka';
import { createLogger } from './logger';

const logger = createLogger('parser');

// Anchor event discriminator is the first 8 bytes of SHA256("event:<EventName>")
// These would be computed from the IDL in a real implementation
// Here we parse based on log content patterns

interface ParsedEvent {
  type: string;
  data: Record<string, unknown>;
}

export class EventProcessor {
  private processedSignatures = new Set<string>();

  constructor(
    private readonly db: Database,
    private readonly kafka: KafkaService
  ) {}

  async processTransaction(signature: string, logs: string[]): Promise<void> {
    // Avoid reprocessing
    if (this.processedSignatures.has(signature)) return;

    // Check DB for already processed
    const alreadyProcessed = await this.db.isTransactionProcessed(signature);
    if (alreadyProcessed) {
      this.processedSignatures.add(signature);
      return;
    }

    // Parse events from logs
    const events = this.parseEvents(logs);

    if (events.length === 0) return;

    logger.debug('Processing transaction events', {
      signature: signature.slice(0, 8) + '...',
      eventCount: events.length,
    });

    // Process each event
    for (const event of events) {
      await this.processEvent(signature, event);
    }

    // Mark as processed
    await this.db.markTransactionProcessed(signature);
    this.processedSignatures.add(signature);

    // Keep set bounded
    if (this.processedSignatures.size > 10_000) {
      const first = this.processedSignatures.values().next().value;
      if (first) this.processedSignatures.delete(first);
    }
  }

  private parseEvents(logs: string[]): ParsedEvent[] {
    const events: ParsedEvent[] = [];

    for (const log of logs) {
      // Anchor emits events as: "Program data: <base64>"
      if (!log.startsWith('Program data: ')) continue;

      // In production: use anchor EventParser with IDL coder
      // const eventParser = new EventParser(PROGRAM_ID, new BorshCoder(IDL));
      // for (const event of eventParser.parseLogs(logs)) { ... }

      // For now, parse structured log messages
      const parsed = this.tryParseEventFromLog(log);
      if (parsed) events.push(parsed);
    }

    // Also try to parse from msg!() output
    for (const log of logs) {
      if (log.includes('Program log: ')) {
        const parsed = this.tryParseStructuredLog(log);
        if (parsed) events.push(parsed);
      }
    }

    return events;
  }

  private tryParseEventFromLog(log: string): ParsedEvent | null {
    try {
      // In production, decode base64 borsh data using IDL
      // const data = Buffer.from(log.replace('Program data: ', ''), 'base64');
      // Use BorshCoder to decode...
      return null;
    } catch {
      return null;
    }
  }

  private tryParseStructuredLog(log: string): ParsedEvent | null {
    const msg = log.replace('Program log: ', '').trim();

    // Match known log patterns from the Anchor program
    if (msg.startsWith('Bought ')) {
      return { type: 'SharesBought', data: { raw: msg } };
    }
    if (msg.startsWith('Market created:')) {
      return { type: 'MarketCreated', data: { raw: msg } };
    }
    if (msg.startsWith('Market ') && msg.includes('resolved')) {
      return { type: 'MarketResolved', data: { raw: msg } };
    }
    if (msg.startsWith('Redeemed ')) {
      return { type: 'SharesRedeemed', data: { raw: msg } };
    }

    return null;
  }

  private async processEvent(signature: string, event: ParsedEvent): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000);

    try {
      switch (event.type) {
        case 'MarketCreated':
          await this.db.insertMarketCreatedEvent(signature, event.data, timestamp);
          await this.kafka.publish(KafkaTopic.MarketEvents, {
            type: 'MARKET_CREATED',
            signature,
            data: event.data,
            timestamp,
          });
          break;

        case 'SharesBought':
          await this.db.insertTradeEvent(signature, event.data, timestamp);
          await this.kafka.publish(KafkaTopic.TradeEvents, {
            type: 'SHARES_BOUGHT',
            signature,
            data: event.data,
            timestamp,
          });
          break;

        case 'MarketResolved':
          await this.db.updateMarketResolution(signature, event.data, timestamp);
          await this.kafka.publish(KafkaTopic.MarketEvents, {
            type: 'MARKET_RESOLVED',
            signature,
            data: event.data,
            timestamp,
          });
          break;

        case 'SharesRedeemed':
          await this.db.insertRedemptionEvent(signature, event.data, timestamp);
          await this.kafka.publish(KafkaTopic.TradeEvents, {
            type: 'SHARES_REDEEMED',
            signature,
            data: event.data,
            timestamp,
          });
          break;

        default:
          logger.debug('Unknown event type', { type: event.type });
      }
    } catch (err) {
      logger.error('Failed to process event', {
        type: event.type,
        signature,
        error: err,
      });
    }
  }
}
