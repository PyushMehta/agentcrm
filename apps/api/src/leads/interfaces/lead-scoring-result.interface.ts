/** What `LeadsService`'s scoring helpers return internally, before being
 * shaped into either `AiLeadScoreResponse` (the `GET /ai/leads/:id/score`
 * wire shape) or persisted via `LeadsRepository.updateLeadScore`/
 * `convertLead`. `source` records which path produced the score — never
 * exposed on the wire itself, but logged, so "why does this lead have
 * this score" is always answerable from server logs. */
export interface LeadScoringResult {
  score: number;
  reason: string;
  source: 'ai' | 'rule-based';
}
