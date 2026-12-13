/**
 * @lib/messaging — RabbitMQ domain events and BullMQ job queues.
 *
 * Rule of thumb:
 *   - RabbitMQ: facts that more than one service cares about (fan-out).
 *   - BullMQ: internal, retryable work owned by a single service.
 */
export * from './events.js';
export * from './membership.js';
export * from './rabbitmq.js';
export * from './queues.js';
