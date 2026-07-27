import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { Organization, Prisma } from '@prisma/client';
import { PrismaTransactionClient } from '../prisma/prisma.service';
import { OrganizationsRepository } from './organizations.repository';
import { slugify } from './utils/slugify';

const MAX_SLUG_ATTEMPTS = 20;

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly organizationsRepository: OrganizationsRepository,
  ) {}

  findById(
    id: string,
    client?: PrismaTransactionClient,
  ): Promise<Organization | null> {
    return this.organizationsRepository.findById(id, client);
  }

  /**
   * Registration only ever supplies a display name — the slug is derived
   * and made unique here, not accepted from the client, so it can't
   * collide with (or spoof) another Organization's slug.
   */
  async createWithUniqueSlug(
    name: string,
    client?: PrismaTransactionClient,
  ): Promise<Organization> {
    const baseSlug = slugify(name);

    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
      const candidate = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
      const existing = await this.organizationsRepository.findBySlug(
        candidate,
        client,
      );
      if (!existing) {
        return this.organizationsRepository.create(
          { name: name.trim(), slug: candidate },
          client,
        );
      }
    }

    // Practically unreachable (20 collisions on the same base slug), but
    // fail loudly rather than looping forever or silently using a
    // non-unique slug — see docs/AUTHENTICATION.md §19, "meaningful error
    // messages, not generic failures."
    throw new InternalServerErrorException(
      `Could not generate a unique organization slug for "${name}" after ${MAX_SLUG_ATTEMPTS} attempts.`,
    );
  }

  /** Used by DuplicateDetectionService (Sprint 18) to persist
   * `PATCH /duplicate-detection/rules`. `rules` is the whole
   * `{ CONTACT: {...}, COMPANY: {...}, DEAL: {...} }` blob — the
   * caller is responsible for merging in the one entity type it
   * actually changed (see DuplicateDetectionService.updateRules). */
  updateDuplicateDetectionRules(
    id: string,
    rules: Prisma.InputJsonValue,
  ): Promise<Organization> {
    return this.organizationsRepository.updateDuplicateDetectionRules(
      id,
      rules,
    );
  }
}
