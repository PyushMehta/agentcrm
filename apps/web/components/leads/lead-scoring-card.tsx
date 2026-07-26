'use client';

import { useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { AiLeadScoreResponse } from '@agentcrm/types';
import { getAiLeadScore, updateLeadScore, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function scoreBadgeVariant(
  score: number,
): 'destructive' | 'secondary' | 'default' {
  if (score < 34) return 'destructive';
  if (score < 67) return 'secondary';
  return 'default';
}

/**
 * Embedded on a Contact's detail page when `status === 'LEAD'`. Click-
 * to-generate (never fetch-on-mount) — same "don't fire an unrequested
 * AI call just because the page opened" reasoning as Sprint 8's
 * `AiAssistantCard`, which this doesn't reuse directly: this card also
 * needs a manual score input + Save, which that generic component has
 * no shape for. `GET /ai/leads/:id/score` never persists anything
 * itself (see README.md "Lead Management") — clicking Save is the only
 * thing that writes `Contact.leadScore`, whether the number in the box
 * came from AI or was typed in by hand.
 */
export function LeadScoringCard({
  accessToken,
  contactId,
  currentScore,
  onScoreSaved,
}: {
  accessToken: string;
  contactId: string;
  currentScore: number | null;
  onScoreSaved: (score: number) => void;
}) {
  const [aiResult, setAiResult] = useState<AiLeadScoreResponse | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [manualScore, setManualScore] = useState(
    currentScore !== null ? String(currentScore) : '',
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate() {
    setIsGenerating(true);
    setError(null);
    try {
      const result = await getAiLeadScore(accessToken, contactId);
      setAiResult(result);
      if (result.status === 'ok') {
        setManualScore(String(result.score));
      }
    } catch (err) {
      setAiResult({
        status: 'unavailable',
        message:
          err instanceof ApiError ? err.message : 'Lead scoring unavailable.',
      });
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSave() {
    const parsed = Number(manualScore);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) {
      setError('Score must be a whole number between 0 and 100.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await updateLeadScore(accessToken, contactId, { score: parsed });
      onScoreSaved(parsed);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save score.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-primary" />
          Lead Score
        </CardTitle>
        {currentScore !== null && (
          <Badge variant={scoreBadgeVariant(currentScore)}>
            {currentScore}/100
          </Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleGenerate()}
            disabled={isGenerating}
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`}
            />
            {isGenerating ? 'Scoring…' : 'Generate AI Score'}
          </Button>
        </div>

        {aiResult?.status === 'unavailable' && (
          <p className="text-sm text-muted-foreground">
            {aiResult.message} You can still set a score manually below.
          </p>
        )}

        {aiResult?.status === 'ok' && (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="mb-1 font-medium">AI suggests {aiResult.score}/100</p>
            <p className="text-muted-foreground">{aiResult.reason}</p>
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="lead-score-input"
              className="text-xs text-muted-foreground"
            >
              Score (0–100)
            </label>
            <Input
              id="lead-score-input"
              type="number"
              min={0}
              max={100}
              value={manualScore}
              onChange={(e) => setManualScore(e.target.value)}
              className="w-24"
            />
          </div>
          <Button
            size="sm"
            onClick={() => void handleSave()}
            disabled={isSaving}
          >
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
