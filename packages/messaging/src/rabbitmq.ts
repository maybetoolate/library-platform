/**
 * RabbitMQ event bus.
 *
 * Topology:
 *   - `library.events` (topic) holds every domain event, routing key = event name.
 *   - `library.events.dlx` (topic) + per-consumer queue dead-letter binding
 *     captures messages a handler could not process, so a poison message never
 *     blocks the queue.
 *
 * Delivery is at-least-once: handlers must be idempotent. Publishing uses a
 * confirm channel, so `publish()` resolves only after the broker accepted the
 * message. If the channel is lost mid-publish the call retries once.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import amqp from 'amqplib';
import type { ConfirmChannel, ConsumeMessage, Connection } from 'amqplib';
import { Errors, type Logger } from '@lib/core';
import {
  createDomainEvent,
  type DomainEvent,
  type EventBus,
  type EventName,
  type DomainEventMap,
  type SubscriptionOptions,
} from './events.js';

export interface RabbitEventBusOptions {
  url: string;
  /** Producer name recorded on every event envelope. */
  producer: string;
  logger: Logger;
  exchange?: string;
  deadLetterExchange?: string;
  reconnectDelayMs?: number;
}

interface StoredSubscription extends SubscriptionOptions {
  consumerTag?: string;
}

export class RabbitEventBus implements EventBus {
  private connection: Connection | null = null;
  private channel: ConfirmChannel | null = null;
  private connecting: Promise<void> | null = null;
  private readonly subscriptions: StoredSubscription[] = [];
  private readonly exchange: string;
  private readonly deadLetterExchange: string;
  private readonly reconnectDelayMs: number;
  private closed = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(private readonly options: RabbitEventBusOptions) {
    this.exchange = options.exchange ?? 'library.events';
    this.deadLetterExchange = options.deadLetterExchange ?? 'library.events.dlx';
    this.reconnectDelayMs = options.reconnectDelayMs ?? 1_000;
  }

  get logger(): Logger {
    return this.options.logger;
  }

  async connect(): Promise<void> {
    if (this.channel) return;
    if (this.connecting) return this.connecting;

    this.connecting = this.open().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async open(): Promise<void> {
    const connection = await amqp.connect(this.options.url);
    const channel = await connection.createConfirmChannel();

    connection.on('error', (error) => {
      this.logger.warn({ err: error }, 'rabbitmq connection error');
    });
    channel.on('error', (error) => {
      this.logger.warn({ err: error }, 'rabbitmq channel error');
    });
    connection.on('close', () => {
      this.channel = null;
      this.connection = null;
      this.scheduleReconnect();
    });

    await channel.assertExchange(this.exchange, 'topic', { durable: true });
    await channel.assertExchange(this.deadLetterExchange, 'topic', { durable: true });

    this.connection = connection;
    this.channel = channel;

    // Re-establish consumers that were registered before (re)connecting.
    for (const subscription of this.subscriptions) {
      await this.consume(subscription);
    }

    this.logger.info({ exchange: this.exchange }, 'rabbitmq connected');
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch((error) => {
        this.logger.error({ err: error }, 'rabbitmq reconnect failed');
        this.scheduleReconnect();
      });
    }, this.reconnectDelayMs);
    this.reconnectTimer.unref();
  }

  private async ensureChannel(): Promise<ConfirmChannel> {
    if (!this.channel) await this.connect();
    if (!this.channel) throw Errors.dependency('RabbitMQ');
    return this.channel;
  }

  async publish<K extends EventName>(name: K, payload: DomainEventMap[K]): Promise<void> {
    const event = createDomainEvent(this.options.producer, name, payload);

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const channel = await this.ensureChannel();
        channel.publish(this.exchange, name, Buffer.from(JSON.stringify(event)), {
          persistent: true,
          contentType: 'application/json',
          messageId: event.id,
          type: name,
          appId: this.options.producer,
          timestamp: Date.now(),
        });
        await channel.waitForConfirms();
        this.logger.debug({ event: name, eventId: event.id }, 'event published');
        return;
      } catch (error) {
        this.logger.warn({ err: error, event: name, attempt }, 'event publish failed');
        if (attempt === 3) throw Errors.dependency('RabbitMQ', error);
        // Drop the broken channel and let the next attempt reconnect.
        this.channel = null;
        await sleep(200 * attempt);
      }
    }
  }

  async subscribe(options: SubscriptionOptions): Promise<void> {
    const existing = this.subscriptions.find((item) => item.queue === options.queue);
    if (existing) {
      // Multiple handlers are not supported for one queue: it would silently
      // drop messages. Fail loudly instead.
      throw new Error(`Subscription for queue '${options.queue}' is already registered`);
    }
    this.subscriptions.push({ ...options });
    await this.connect();
  }

  private async consume(subscription: StoredSubscription): Promise<void> {
    const channel = this.channel;
    if (!channel) return;

    await channel.assertQueue(subscription.queue, {
      durable: true,
      deadLetterExchange: this.deadLetterExchange,
    });
    for (const pattern of subscription.patterns) {
      await channel.bindQueue(subscription.queue, this.exchange, pattern);
    }
    await channel.prefetch(subscription.prefetch ?? 10);

    const { consumerTag } = await channel.consume(
      subscription.queue,
      (message) => {
        void this.handle(subscription, message);
      },
      { noAck: false },
    );
    subscription.consumerTag = consumerTag;

    this.logger.info(
      { queue: subscription.queue, patterns: subscription.patterns },
      'event consumer registered',
    );
  }

  private async handle(
    subscription: StoredSubscription,
    message: ConsumeMessage | null,
  ): Promise<void> {
    if (!message) return;
    const channel = this.channel;
    if (!channel) return;

    try {
      const event = this.parseMessage(message);
      await subscription.handler(event);
      channel.ack(message);
    } catch (error) {
      const headers = message.properties.headers ?? {};
      const attempt = Number(headers['x-attempt'] ?? 0);

      this.logger.error(
        {
          err: error,
          queue: subscription.queue,
          messageId: message.properties.messageId,
          type: message.properties.type,
          attempt,
        },
        'event handler failed',
      );

      // Transient failures (database blips, SMTP timeouts) are retried a few
      // times before the message is dead-lettered. A poison message still ends
      // up in the DLX, so it can never block the queue.
      if (attempt < 3) {
        try {
          channel.sendToQueue(subscription.queue, message.content, {
            persistent: true,
            contentType: message.properties.contentType,
            messageId: message.properties.messageId,
            type: message.properties.type,
            appId: message.properties.appId,
            timestamp: message.properties.timestamp,
            headers: { ...headers, 'x-attempt': attempt + 1 },
          });
          channel.ack(message);
          return;
        } catch (retryError) {
          this.logger.error(
            { err: retryError, queue: subscription.queue },
            'could not requeue event; dead-lettering',
          );
        }
      }

      channel.nack(message, false, false);
    }
  }

  private parseMessage(message: ConsumeMessage): DomainEvent {
    const parsed = JSON.parse(message.content.toString('utf8')) as Partial<DomainEvent>;
    if (
      typeof parsed.id !== 'string' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.payload !== 'object' ||
      parsed.payload === null
    ) {
      throw new Error('Malformed domain event envelope');
    }
    return {
      id: parsed.id,
      name: parsed.name as EventName,
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      occurredAt:
        typeof parsed.occurredAt === 'string' ? parsed.occurredAt : new Date().toISOString(),
      producer: typeof parsed.producer === 'string' ? parsed.producer : 'unknown',
      payload: parsed.payload as DomainEvent['payload'],
    };
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch (error) {
      this.logger.debug({ err: error }, 'error while closing rabbitmq connection');
    } finally {
      this.channel = null;
      this.connection = null;
    }
  }
}
