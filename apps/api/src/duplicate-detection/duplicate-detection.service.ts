import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  DuplicateDetectionRules,
  DuplicateMatch,
  MergeableRecord,
  MergeEntityType,
  ScorePairResult,
} from '@agentcrm/types';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';
import { DealsService } from '../deals/deals.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { AiService } from '../ai/ai.service';
import { DetectDuplicatesRequestDto } from './dto/detect-duplicates-request.dto';
import { ScorePairRequestDto } from './dto/score-pair-request.dto';
import { UpdateDetectionRulesDto } from './dto/update-detection-rules.dto';
import { PaginatedDuplicateMatchesResponseDto } from './dto/detect-duplicates-response.dto';
import { scoreWithRules } from './utils/rule-based-matcher.util';
import { toRuleMatchable, buildAiVariables } from './utils/record-adapter.util';
import type { CandidatePair } from './interfaces/duplicate-match.interface';

// A scan compares every candidate record against every other one
// (O(n²) pairs) entirely in memory — cheap for the rule-based pass,
// but bounds it to something a request can finish in reasonable time
// regardless of how large the Organization's dataset actually is. See
// README.md "Duplicate Detection & Merge §Performance considerations."
const MAX_SCAN_CANDIDATES = 200;

// Even when AI scoring is requested, only the most promising
// rule-matched candidates are actually sent to the model — an O(n²)
// scan of a few hundred records already produces thousands of pairs,
// and calling an LLM for every one of them is neither fast nor
// affordable. Rule-based scoring runs first, for every pair, as a free
// pre-filter; AI augments only the top matches. See this class's own
// doc comment. Kept deliberately small (not the ~20 a cloud provider
// might comfortably handle) — this sprint's own verification against a
// real local Ollama model measured 20-38 SECONDS per call, and even
// scored concurrently (see `Promise.all` below), a slow/single-worker
// local provider can still serialize internally.
const MAX_AI_SCORED_PAIRS = 10;

const DEFAULT_RULES: DuplicateDetectionRules = {
  scoreThreshold: 75,
  enableAi: true,
  enableRuleBased: true,
};

/**
 * Owns duplicate SCAN/SCORE business rules — read-only, never writes
 * anything (see `MergeService` for the one write path this feature
 * has). Rule-based scoring (`scoreWithRules`, utils/
 * rule-based-matcher.util.ts) always runs first, for every candidate
 * pair — it's free, synchronous, and never fails, unlike AI. It serves
 * TWO purposes at once: (1) the brief's own "rule-based fallback when
 * AI is unavailable," and (2) the practical pre-filter that keeps an
 * O(n²) scan's AI-scoring cost bounded (see `MAX_AI_SCORED_PAIRS`).
 * `combinedScore` is always `max(aiScore ?? 0, rulesScore)` — a real
 * rule-based signal is never suppressed just because AI scored the
 * same pair lower or was unavailable, which is also what makes the
 * "AI unavailable → automatic rule-based fallback" constraint true
 * without any special-casing: the rules score was already computed
 * either way.
 *
 * Soft-deleted records are excluded automatically — every
 * `ContactsService`/`CompaniesService`/`DealsService.findAll` call
 * this Service makes already filters `deletedAt: null`, the same
 * Organization-scoped query every list page uses; there is no
 * separate "exclude deleted" step to get wrong.
 */
@Injectable()
export class DuplicateDetectionService {
  constructor(
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
    private readonly dealsService: DealsService,
    private readonly organizationsService: OrganizationsService,
    private readonly aiService: AiService,
  ) {}

  async detectDuplicates(
    organizationId: string,
    dto: DetectDuplicatesRequestDto,
  ): Promise<PaginatedDuplicateMatchesResponseDto> {
    const rules = await this.getRules(organizationId, dto.entityType);
    const threshold = dto.scoreThreshold ?? rules.scoreThreshold;
    const method = dto.method ?? (rules.enableAi ? 'both' : 'rules');
    const useAi = method !== 'rules' && rules.enableAi;

    const records = await this.fetchCandidates(organizationId, dto.entityType);

    let pairs: CandidatePair<MergeableRecord>[];
    if (dto.recordId) {
      const focus =
        records.find((r) => r.id === dto.recordId) ??
        (await this.fetchOne(organizationId, dto.entityType, dto.recordId));
      pairs = this.buildRulePairs(
        dto.entityType,
        records.filter((r) => r.id !== dto.recordId),
        focus,
      );
    } else {
      pairs = this.buildAllRulePairs(dto.entityType, records);
    }

    // Only pairs with at least one rule-based signal are real
    // candidates — see this class's doc comment.
    const candidates = pairs.filter((pair) => pair.rulesScore > 0);
    candidates.sort((a, b) => b.rulesScore - a.rulesScore);

    const aiScored = useAi ? candidates.slice(0, MAX_AI_SCORED_PAIRS) : [];
    // Scored concurrently, not one-at-a-time — a real local model
    // (Ollama) observed during this sprint's own verification took
    // 20-38 SECONDS per call, so scoring even `MAX_AI_SCORED_PAIRS`
    // sequentially could make one scan take several minutes. `Promise.
    // all` is a strict improvement whenever the configured provider can
    // actually serve concurrent requests, and merely no worse than the
    // sequential version when it can't (e.g. a single-worker local
    // model that queues internally regardless).
    const aiResultsByPair = new Map(
      await Promise.all(
        aiScored.map(
          async (pair) =>
            [
              pair,
              await this.scoreWithAi(organizationId, dto.entityType, pair),
            ] as const,
        ),
      ),
    );

    const matches: DuplicateMatch[] = [];
    for (const pair of candidates) {
      const aiResult = aiResultsByPair.get(pair) ?? null;

      const combinedScore = Math.max(aiResult?.score ?? 0, pair.rulesScore);
      if (combinedScore < threshold) continue;

      const matchedFields = Array.from(
        new Set([
          ...(aiResult?.matchedFields ?? []),
          ...pair.rulesMatchedFields,
        ]),
      );

      matches.push({
        id1: pair.record1.id,
        id2: pair.record2.id,
        record1: pair.record1,
        record2: pair.record2,
        aiScore: aiResult?.score ?? null,
        rulesScore: pair.rulesScore,
        combinedScore,
        reasoning: aiResult?.reasoning ?? pair.rulesReasoning,
        matchedFields,
      });
    }

    matches.sort((a, b) => b.combinedScore - a.combinedScore);

    const total = matches.length;
    const start = (dto.page - 1) * dto.limit;
    const page = matches.slice(start, start + dto.limit);

    return PaginatedDuplicateMatchesResponseDto.build(
      page,
      total,
      dto.page,
      dto.limit,
    );
  }

  async scorePair(
    organizationId: string,
    dto: ScorePairRequestDto,
  ): Promise<ScorePairResult> {
    const [record1, record2] = await Promise.all([
      this.fetchOne(organizationId, dto.entityType, dto.id1),
      this.fetchOne(organizationId, dto.entityType, dto.id2),
    ]);

    const rulesResult = scoreWithRules(
      toRuleMatchable(dto.entityType, record1),
      toRuleMatchable(dto.entityType, record2),
    );
    const pair: CandidatePair<MergeableRecord> = {
      record1,
      record2,
      rulesScore: rulesResult.score,
      rulesMatchedFields: rulesResult.matchedFields,
      rulesReasoning: rulesResult.reasoning,
    };

    const aiResult = await this.scoreWithAi(
      organizationId,
      dto.entityType,
      pair,
    );
    const combinedScore = Math.max(aiResult?.score ?? 0, rulesResult.score);
    const matchedFields = Array.from(
      new Set([
        ...(aiResult?.matchedFields ?? []),
        ...rulesResult.matchedFields,
      ]),
    );

    return {
      aiScore: aiResult?.score ?? null,
      rulesScore: rulesResult.score,
      combinedScore,
      reasoning: aiResult?.reasoning ?? rulesResult.reasoning,
      matchedFields,
    };
  }

  async getRules(
    organizationId: string,
    entityType: MergeEntityType,
  ): Promise<DuplicateDetectionRules> {
    const org = await this.organizationsService.findById(organizationId);
    if (!org) {
      throw new NotFoundException(
        `Organization ${organizationId} was not found.`,
      );
    }
    const blob =
      (org.duplicateDetectionRules as Record<
        string,
        Partial<DuplicateDetectionRules>
      > | null) ?? {};
    return { ...DEFAULT_RULES, ...blob[entityType] };
  }

  async updateRules(
    organizationId: string,
    dto: UpdateDetectionRulesDto,
  ): Promise<DuplicateDetectionRules> {
    const org = await this.organizationsService.findById(organizationId);
    if (!org) {
      throw new NotFoundException(
        `Organization ${organizationId} was not found.`,
      );
    }
    const blob =
      (org.duplicateDetectionRules as Record<
        string,
        Partial<DuplicateDetectionRules>
      > | null) ?? {};
    const current = { ...DEFAULT_RULES, ...blob[dto.entityType] };
    const updated: DuplicateDetectionRules = {
      scoreThreshold: dto.scoreThreshold ?? current.scoreThreshold,
      enableAi: dto.enableAi ?? current.enableAi,
      enableRuleBased: dto.enableRuleBased ?? current.enableRuleBased,
    };

    await this.organizationsService.updateDuplicateDetectionRules(
      organizationId,
      { ...blob, [dto.entityType]: updated } as Prisma.InputJsonValue,
    );

    return updated;
  }

  private async fetchCandidates(
    organizationId: string,
    entityType: MergeEntityType,
  ): Promise<MergeableRecord[]> {
    const pageParams = {
      page: 1,
      limit: MAX_SCAN_CANDIDATES,
      sortBy: 'createdAt' as const,
      sortOrder: 'desc' as const,
    };
    if (entityType === 'CONTACT') {
      return (await this.contactsService.findAll(organizationId, pageParams))
        .data;
    }
    if (entityType === 'COMPANY') {
      return (await this.companiesService.findAll(organizationId, pageParams))
        .data;
    }
    return (await this.dealsService.findAll(organizationId, pageParams)).data;
  }

  private async fetchOne(
    organizationId: string,
    entityType: MergeEntityType,
    id: string,
  ): Promise<MergeableRecord> {
    if (entityType === 'CONTACT') {
      return this.contactsService.findOne(id, organizationId);
    }
    if (entityType === 'COMPANY') {
      return this.companiesService.findOne(id, organizationId);
    }
    return this.dealsService.findOne(id, organizationId);
  }

  private buildAllRulePairs(
    entityType: MergeEntityType,
    records: MergeableRecord[],
  ): CandidatePair<MergeableRecord>[] {
    const pairs: CandidatePair<MergeableRecord>[] = [];
    for (const [i, record1] of records.entries()) {
      for (const record2 of records.slice(i + 1)) {
        pairs.push(this.scorePairWithRules(entityType, record1, record2));
      }
    }
    return pairs;
  }

  private buildRulePairs(
    entityType: MergeEntityType,
    others: MergeableRecord[],
    focus: MergeableRecord,
  ): CandidatePair<MergeableRecord>[] {
    return others.map((other) =>
      this.scorePairWithRules(entityType, focus, other),
    );
  }

  private scorePairWithRules(
    entityType: MergeEntityType,
    record1: MergeableRecord,
    record2: MergeableRecord,
  ): CandidatePair<MergeableRecord> {
    const result = scoreWithRules(
      toRuleMatchable(entityType, record1),
      toRuleMatchable(entityType, record2),
    );
    return {
      record1,
      record2,
      rulesScore: result.score,
      rulesMatchedFields: result.matchedFields,
      rulesReasoning: result.reasoning,
    };
  }

  /** Never throws — an AI failure (unconfigured provider, timeout,
   * malformed output) degrades to `null`, which every caller already
   * treats as "no AI score for this pair," falling back to the
   * rule-based score that was already computed regardless. */
  private async scoreWithAi(
    organizationId: string,
    entityType: MergeEntityType,
    pair: CandidatePair<MergeableRecord>,
  ): Promise<{
    score: number;
    reasoning: string;
    matchedFields: string[];
  } | null> {
    const varsA = buildAiVariables(entityType, pair.record1);
    const varsB = buildAiVariables(entityType, pair.record2);

    const result = await this.aiService.generateDuplicateScore(
      'duplicate-scorer',
      {
        recordAName: varsA.name,
        recordAEmail: varsA.email,
        recordAPhone: varsA.phone,
        recordACompany: varsA.company,
        recordACustomFields: varsA.customFields,
        recordACreated: varsA.created,
        recordBName: varsB.name,
        recordBEmail: varsB.email,
        recordBPhone: varsB.phone,
        recordBCompany: varsB.company,
        recordBCustomFields: varsB.customFields,
        recordBCreated: varsB.created,
      },
      { entityType: entityType.toLowerCase(), entityId: pair.record1.id },
    );

    if (result.status !== 'ok') return null;
    return {
      score: result.score,
      reasoning: result.reasoning,
      matchedFields: result.matchedFields,
    };
  }
}
