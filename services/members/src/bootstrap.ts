/**
 * Idempotent administrator bootstrap.
 *
 * Development convenience only: when no admin exists and credentials are
 * provided, the first administrator is created. In production, provision staff
 * accounts through a controlled migration/runbook and omit these variables.
 */
import { hashPassword, normalizeEmail, type Logger } from '@lib/core';
import type { MembersRepository } from './repository/members.repository.js';

export interface BootstrapAdminOptions {
  repository: MembersRepository;
  email?: string | undefined;
  password?: string | undefined;
  displayName: string;
  logger: Logger;
  /** Must be explicitly enabled when running with NODE_ENV=production. */
  allowInProduction?: boolean;
}

export async function bootstrapAdministrator(options: BootstrapAdminOptions): Promise<void> {
  if (process.env.NODE_ENV === 'production' && options.allowInProduction !== true) {
    options.logger.info(
      'admin bootstrap disabled in production (set ALLOW_ADMIN_BOOTSTRAP=true to opt in)',
    );
    return;
  }
  if (!options.email || !options.password) {
    options.logger.debug('admin bootstrap skipped (ADMIN_EMAIL/ADMIN_PASSWORD not set)');
    return;
  }

  const admins = await options.repository.countAdmins();
  if (admins > 0) {
    options.logger.debug('admin bootstrap skipped (an administrator already exists)');
    return;
  }

  try {
    await options.repository.createStaffAccount({
      email: normalizeEmail(options.email),
      passwordHash: await hashPassword(options.password),
      displayName: options.displayName,
      role: 'admin',
      status: 'active',
      emailVerified: true,
    });
    options.logger.warn({ email: options.email }, 'bootstrapped administrator account');
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError.code === '23505') {
      options.logger.warn(
        { email: options.email },
        'admin bootstrap skipped: email already belongs to another account',
      );
      return;
    }
    throw error;
  }
}
