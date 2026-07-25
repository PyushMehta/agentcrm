/**
 * Every failure mode SmtpProvider/ImapProvider can hit, normalized to one
 * small vocabulary — same "never leak provider-specific code outside the
 * Provider" posture as AiProviderError (see src/ai/errors). Nothing above
 * the Provider boundary needs to know whether a failure came from
 * nodemailer or imapflow, only what kind of failure it was.
 */
export type EmailProviderErrorReason =
  'connection_failed' | 'auth_failed' | 'send_failed' | 'sync_failed';

export class EmailProviderError extends Error {
  constructor(
    public readonly reason: EmailProviderErrorReason,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'EmailProviderError';
  }
}
