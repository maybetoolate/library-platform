/**
 * Per-request notifications context.
 */
import DataLoader from 'dataloader';
import {
  createContextBuilder,
  type BaseContext,
  type Logger,
  type RequestLike,
  type TokenConfig,
} from '@lib/core';
import type { NotificationRow } from './db/schema.js';
import type { NotificationsRepository } from './repository/notifications.repository.js';
import type { NotificationsService } from './service/notifications.service.js';

export interface NotificationsLoaders {
  notificationById: DataLoader<string, NotificationRow | null>;
}

export interface NotificationsServices {
  notifications: NotificationsService;
}

export interface NotificationsContext extends BaseContext {
  loaders: NotificationsLoaders;
  services: NotificationsServices;
}

export interface NotificationsContextDeps {
  repository: NotificationsRepository;
  services: NotificationsServices;
  logger: Logger;
  tokenConfig: TokenConfig;
}

function createLoaders(repository: NotificationsRepository): NotificationsLoaders {
  const notificationById = new DataLoader<string, NotificationRow | null>(async (ids) => {
    const rows = await repository.findByIds([...new Set(ids)]);
    const map = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => map.get(id) ?? null);
  });

  return { notificationById };
}

export function createNotificationsContextFactory(deps: NotificationsContextDeps) {
  const buildBaseContext = createContextBuilder({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
  });

  return async (request: RequestLike): Promise<NotificationsContext> => {
    const base = await buildBaseContext(request);
    return {
      ...base,
      services: deps.services,
      loaders: createLoaders(deps.repository),
    };
  };
}
