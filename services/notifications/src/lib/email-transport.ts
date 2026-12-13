/**
 * Email transport.
 *
 * Development runs without SMTP: messages are logged so the flow can be
 * exercised end-to-end. Any `SMTP_URL` (for example Mailpit's
 * `smtp://localhost:1025`) switches to real delivery.
 */
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { Logger } from '@lib/core';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
  close(): void;
}

export interface EmailTransportOptions {
  smtpUrl: string;
  from: string;
  logger: Logger;
}

class LoggingEmailTransport implements EmailTransport {
  constructor(
    private readonly from: string,
    private readonly logger: Logger,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    this.logger.info(
      { from: this.from, to: message.to, subject: message.subject },
      'email transport disabled; would have sent message',
    );
  }

  close(): void {
    // Nothing to close.
  }
}

class SmtpEmailTransport implements EmailTransport {
  private readonly transporter: Transporter;

  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    this.transporter = nodemailer.createTransport(smtpUrl);
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }

  close(): void {
    this.transporter.close();
  }
}

export function createEmailTransport(options: EmailTransportOptions): EmailTransport {
  if (!options.smtpUrl.trim()) {
    options.logger.warn('SMTP_URL is empty; emails will be logged instead of sent');
    return new LoggingEmailTransport(options.from, options.logger);
  }
  return new SmtpEmailTransport(options.smtpUrl, options.from);
}
