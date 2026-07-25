import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { EmailProviderError } from '../errors/email-provider.error';
import type {
  EmailAccountCredentials,
  EmailSendProvider,
  OutgoingEmail,
  SentEmailResult,
} from './email-provider.interface';

/**
 * The `EmailSendProvider` implementation — a thin wrapper around
 * nodemailer's SMTP transport. No connection pooling, no retry logic: the
 * brief specifies "everything synchronous," so a send either succeeds
 * within the request or the caller (EmailSendService) surfaces the
 * failure immediately.
 */
@Injectable()
export class SmtpProvider implements EmailSendProvider {
  async verifyConnection(credentials: EmailAccountCredentials): Promise<void> {
    const transporter = this.buildTransporter(credentials);
    try {
      await transporter.verify();
    } catch (err) {
      throw this.normalizeError(err, 'connection_failed');
    } finally {
      transporter.close();
    }
  }

  async send(
    credentials: EmailAccountCredentials,
    email: OutgoingEmail,
  ): Promise<SentEmailResult> {
    const transporter = this.buildTransporter(credentials);
    try {
      const info = await transporter.sendMail({
        from: email.fromName
          ? { name: email.fromName, address: email.fromAddress }
          : email.fromAddress,
        to: email.to,
        cc: email.cc,
        bcc: email.bcc,
        subject: email.subject,
        text: email.bodyText,
        html: email.bodyHtml,
        inReplyTo: email.inReplyTo,
        references: email.inReplyTo ? [email.inReplyTo] : undefined,
      });
      return { messageId: info.messageId, sentAt: new Date() };
    } catch (err) {
      throw this.normalizeError(err, 'send_failed');
    } finally {
      transporter.close();
    }
  }

  private buildTransporter(credentials: EmailAccountCredentials) {
    return createTransport({
      host: credentials.host,
      port: credentials.port,
      secure: credentials.secure,
      auth: {
        user: credentials.username,
        pass: credentials.password,
      },
    });
  }

  private normalizeError(
    err: unknown,
    fallbackReason: 'connection_failed' | 'send_failed',
  ): EmailProviderError {
    const message = err instanceof Error ? err.message : 'SMTP error.';
    const isAuthFailure =
      /auth|credential|invalid login|username|password/i.test(message);
    return new EmailProviderError(
      isAuthFailure ? 'auth_failed' : fallbackReason,
      message,
      err,
    );
  }
}
