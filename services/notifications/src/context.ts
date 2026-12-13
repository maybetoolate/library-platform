/**
 * Per-request notifications context.
 */
import type DataLoader from 'dataloader';
import {
  createByIdLoader,
  createServiceContextFactory,
  type BaseContext,
  type Logger,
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

export function createNotificationsContextFactory(deps: NotificationsContextDeps) {
  return createServiceContextFactory({
    logger: deps.logger,
    tokenConfig: deps.tokenConfig,
    services: deps.services,
    createLoaders: () => ({
      notificationById: createByIdLoader((ids) => deps.repository.findByIds(ids)),
    }),
  });
}
