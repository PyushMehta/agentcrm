import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12; // recommended IV length for GCM
const AUTH_TAG_LENGTH_BYTES = 16;

/**
 * Encrypts/decrypts SMTP/IMAP passwords at rest with AES-256-GCM, keyed by
 * `EMAIL_ENCRYPTION_KEY` (see env.validation.ts — validated at startup,
 * same "must look right or throw" discipline as the JWT key pair). This is
 * the ONLY place in the Email module that touches a raw password: callers
 * pass a plaintext password in, get an opaque encrypted string back for
 * storage, and only decrypt it again transiently, in memory, at the moment
 * a real SMTP/IMAP connection is opened (see SmtpProvider/ImapProvider).
 * Never logged, never included in any DTO.
 *
 * Storage format is `iv:authTag:ciphertext`, each hex-encoded — a random
 * IV per encryption (required for GCM's security guarantees; reusing an
 * IV with the same key breaks confidentiality) concatenated with the
 * auth tag GCM produces to detect tampering.
 */
@Injectable()
export class EmailCredentialCipher {
  private readonly key: Buffer;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    const hexKey: string = config.get('EMAIL_ENCRYPTION_KEY', {
      infer: true,
    });
    this.key = Buffer.from(hexKey, 'hex');
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_LENGTH_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return [
      iv.toString('hex'),
      authTag.toString('hex'),
      ciphertext.toString('hex'),
    ].join(':');
  }

  decrypt(encrypted: string): string {
    const [ivHex, authTagHex, ciphertextHex] = encrypted.split(':');
    if (!ivHex || !authTagHex || !ciphertextHex) {
      throw new Error('Malformed encrypted email credential.');
    }
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    if (authTag.length !== AUTH_TAG_LENGTH_BYTES) {
      throw new Error('Malformed encrypted email credential.');
    }
    const decipher = createDecipheriv(ALGORITHM, this.key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextHex, 'hex')),
      decipher.final(),
    ]);
    return plaintext.toString('utf8');
  }
}
