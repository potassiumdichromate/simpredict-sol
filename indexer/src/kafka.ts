// indexer/src/kafka.ts
// Kafka event streaming service

import { Kafka, Producer, Consumer, CompressionTypes, logLevel } from 'kafkajs';
import { createLogger } from './logger';

const logger = createLogger('kafka');

export enum KafkaTopic {
  MarketEvents = 'simpredict.market-events',
  TradeEvents = 'simpredict.trade-events',
  RiskAlerts = 'simpredict.risk-alerts',
  PriceUpdates = 'simpredict.price-updates',
}

export interface KafkaMessage {
  type: string;
  signature?: string;
  data: Record<string, unknown>;
  timestamp: number;
}

export class KafkaService {
  private kafka: Kafka;
  private producer: Producer;
  private consumers: Map<string, Consumer> = new Map();
  private isConnected = false;

  constructor() {
    this.kafka = new Kafka({
      clientId: process.env.KAFKA_CLIENT_ID || 'simpredict-indexer',
      brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
      logLevel: logLevel.WARN,
      retry: {
        initialRetryTime: 100,
        retries: 8,
        maxRetryTime: 30000,
      },
    });

    this.producer = this.kafka.producer({
      compression: CompressionTypes.GZIP,
      allowAutoTopicCreation: true,
      transactionTimeout: 30000,
    });
  }

  async connect(): Promise<void> {
    try {
      await this.producer.connect();
      this.isConnected = true;

      // Create topics if they don't exist
      const admin = this.kafka.admin();
      await admin.connect();
      await admin.createTopics({
        waitForLeaders: true,
        topics: Object.values(KafkaTopic).map((topic) => ({
          topic,
          numPartitions: 3,
          replicationFactor: 1,
          configEntries: [
            { name: 'retention.ms', value: '604800000' }, // 7 days
            { name: 'compression.type', value: 'gzip' },
          ],
        })),
      });
      await admin.disconnect();

      logger.info('Kafka producer connected');
    } catch (err) {
      logger.error('Failed to connect to Kafka', { error: err });
      // Continue without Kafka (degraded mode)
      this.isConnected = false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.isConnected) {
      await this.producer.disconnect();
      for (const consumer of this.consumers.values()) {
        await consumer.disconnect();
      }
    }
    logger.info('Kafka disconnected');
  }

  async publish(topic: KafkaTopic, message: KafkaMessage): Promise<void> {
    if (!this.isConnected) {
      logger.debug('Kafka not connected, skipping publish', { topic, type: message.type });
      return;
    }

    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key: message.signature ?? String(message.timestamp),
            value: JSON.stringify(message),
            headers: {
              'content-type': 'application/json',
              'event-type': message.type,
            },
          },
        ],
      });

      logger.debug('Published Kafka message', { topic, type: message.type });
    } catch (err) {
      logger.error('Failed to publish Kafka message', { topic, error: err });
    }
  }

  async publishBatch(topic: KafkaTopic, messages: KafkaMessage[]): Promise<void> {
    if (!this.isConnected || messages.length === 0) return;

    try {
      await this.producer.send({
        topic,
        messages: messages.map((m) => ({
          key: m.signature ?? String(m.timestamp),
          value: JSON.stringify(m),
        })),
      });
    } catch (err) {
      logger.error('Failed to publish batch', { topic, count: messages.length, error: err });
    }
  }

  async subscribe(
    topic: KafkaTopic,
    groupId: string,
    handler: (message: KafkaMessage) => Promise<void>
  ): Promise<void> {
    const consumer = this.kafka.consumer({ groupId });
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: false });

    await consumer.run({
      eachMessage: async ({ message }) => {
        if (!message.value) return;
        try {
          const parsed = JSON.parse(message.value.toString()) as KafkaMessage;
          await handler(parsed);
        } catch (err) {
          logger.error('Error processing Kafka message', { error: err });
        }
      },
    });

    this.consumers.set(`${topic}:${groupId}`, consumer);
  }
}
