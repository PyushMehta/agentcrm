/** One candidate pair mid-scan, before AI augmentation — the shape
 * `DuplicateDetectionService`'s rule-based pre-filter pass produces,
 * generic over whatever Prisma "with relations" entity type the
 * caller is scanning (`ContactWithRelations`/`CompanyWithRelations`/
 * `DealWithRelations`). See `DuplicateDetectionService`'s doc comment
 * for why rule-based scoring runs first, for every pair, and AI only
 * augments the most promising candidates. */
export interface CandidatePair<T> {
  record1: T;
  record2: T;
  rulesScore: number;
  rulesMatchedFields: string[];
  rulesReasoning: string;
}
