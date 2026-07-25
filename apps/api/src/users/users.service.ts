import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { User } from '@prisma/client';
import { EnvironmentVariables } from '../config/env.validation';
import { PrismaTransactionClient } from '../prisma/prisma.service';
import { UsersRepository } from './users.repository';

/**
 * Owns User CRUD and — deliberately — password hashing/verification.
 * A password is a User attribute; encapsulating bcrypt here means nothing
 * outside this service needs to know how passwords are hashed, only that
 * UsersService can create a User from a plaintext password and verify one
 * later. AuthService orchestrates *flows*; this service owns the *entity*.
 * See docs/AUTHENTICATION.md §6.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly configService: ConfigService<EnvironmentVariables, true>,
  ) {}

  /** Emails are matched case-insensitively; always normalize before lookup or storage. */
  normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findByEmail(this.normalizeEmail(email));
  }

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findById(id);
  }

  async createUser(
    input: { email: string; password: string; name: string },
    client?: PrismaTransactionClient,
  ): Promise<User> {
    const email = this.normalizeEmail(input.email);

    const existing = await this.usersRepository.findByEmail(email, client);
    if (existing) {
      // Intentionally NOT reused for login failures (§18/§19 in
      // docs/AUTHENTICATION.md: enumeration protection matters at LOGIN,
      // not at registration — a registration form telling you an email is
      // taken is normal, expected UX, not a security leak).
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await this.hashPassword(input.password);

    return this.usersRepository.create(
      { email, passwordHash, name: input.name.trim() },
      client,
    );
  }

  private async hashPassword(plainPassword: string): Promise<string> {
    const rounds = this.configService.get('BCRYPT_SALT_ROUNDS', {
      infer: true,
    });
    return bcrypt.hash(plainPassword, rounds);
  }

  /**
   * Verifies a password and, on success, transparently rehashes it if it
   * was hashed with a weaker cost factor than the currently configured
   * one — see docs/AUTHENTICATION.md §6 ("rehash-on-login"). Security
   * improves for active users automatically, without a forced reset.
   */
  async verifyPassword(user: User, plainPassword: string): Promise<boolean> {
    const isValid = await bcrypt.compare(plainPassword, user.passwordHash);
    if (!isValid) {
      return false;
    }

    const currentRounds = this.configService.get('BCRYPT_SALT_ROUNDS', {
      infer: true,
    });
    const hashRounds = bcrypt.getRounds(user.passwordHash);
    if (hashRounds < currentRounds) {
      const newHash = await this.hashPassword(plainPassword);
      await this.usersRepository.updatePasswordHash(user.id, newHash);
    }

    return true;
  }
}
