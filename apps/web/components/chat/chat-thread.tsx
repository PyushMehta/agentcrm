'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, RotateCcw, Send, Sparkles, Wrench } from 'lucide-react';
import type { ConversationMessage, RagConfidenceLevel } from '@agentcrm/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { MarkdownContent } from '@/components/activities/markdown-content';
import { ToolCard } from './tool-card';
import { cn } from '@/lib/utils';

const CONFIDENCE_STYLES: Record<RagConfidenceLevel, string> = {
  high: 'border-emerald-500/50 text-emerald-700 dark:text-emerald-400',
  medium: 'border-amber-500/50 text-amber-700 dark:text-amber-400',
  low: 'border-muted-foreground/30 text-muted-foreground',
};

/**
 * The message thread + input box. Deliberately no streaming/typing
 * animation (out of scope for this sprint — see README.md "AI Chat
 * Assistant §Future streaming") — a message simply appears once the
 * request resolves, same "loading state, then result" pattern as every
 * other AI feature in this app (`AiSummaryCard`, `AiAssistantCard`,
 * `AiRagPanel`).
 */
export function ChatThread({
  messages,
  isLoadingThread,
  isSending,
  error,
  input,
  onInputChange,
  onSend,
  onRetry,
  pendingConfirmation,
  isConfirming,
  onConfirmTool,
  onCancelTool,
}: {
  messages: ConversationMessage[];
  isLoadingThread: boolean;
  isSending: boolean;
  error: string | null;
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onRetry: () => void;
  /** Set when `POST /agent/decide` returned `requiresConfirmation: true`
   * — a proposed WRITE tool call awaiting the user's explicit Confirm/
   * Cancel, per Sprint 12. Nothing has executed yet. */
  pendingConfirmation: {
    tool: string;
    arguments: Record<string, unknown>;
  } | null;
  isConfirming: boolean;
  onConfirmTool: () => void;
  onCancelTool: () => void;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending, error, pendingConfirmation]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-1">
        {isLoadingThread ? (
          <div className="flex flex-col gap-3 py-4">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-lg bg-muted/40"
              />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-16 text-center text-muted-foreground">
            <Sparkles className="h-6 w-6" />
            <p className="text-sm">
              Ask a question about your CRM&rsquo;s uploaded knowledge base.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 py-4">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </div>
        )}

        {isSending && (
          <div className="mb-4 flex animate-pulse flex-col gap-2 rounded-lg border bg-muted/30 p-3">
            <div className="h-3 w-3/4 rounded bg-muted" />
            <div className="h-3 w-1/2 rounded bg-muted" />
          </div>
        )}

        {error && !isSending && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        )}

        {pendingConfirmation && (
          <div className="mb-4">
            <ToolCard
              tool={pendingConfirmation.tool}
              toolArguments={pendingConfirmation.arguments}
              isConfirming={isConfirming}
              onConfirm={onConfirmTool}
              onCancel={onCancelTool}
            />
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="flex gap-2 border-t pt-3">
        <Textarea
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            pendingConfirmation
              ? 'Confirm or cancel the pending action above to continue…'
              : 'Ask a question… (Enter to send, Shift+Enter for a new line)'
          }
          rows={2}
          disabled={isSending || Boolean(pendingConfirmation)}
          className="flex-1 resize-none"
        />
        <Button
          onClick={onSend}
          disabled={isSending || !input.trim() || Boolean(pendingConfirmation)}
          className="self-end"
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ConversationMessage }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'USER';

  function handleCopy() {
    void navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className={cn('flex flex-col gap-1.5', isUser && 'items-end')}>
      <div
        className={cn(
          'max-w-[80%] rounded-lg px-3 py-2 text-sm',
          isUser ? 'bg-primary text-primary-foreground' : 'border bg-card',
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <MarkdownContent content={message.content} />
        )}
      </div>

      {!isUser && message.toolResult && (
        <div className="flex max-w-[80%] items-center gap-1.5 px-1 text-xs text-muted-foreground">
          <Wrench className="h-3 w-3" />
          <span>
            {message.toolResult.success
              ? 'Tool ran successfully'
              : 'Tool failed'}
          </span>
        </div>
      )}

      {!isUser && (
        <div className="flex items-center gap-2 px-1">
          {message.confidence && (
            <Badge
              variant="outline"
              className={cn(
                'text-[10px]',
                CONFIDENCE_STYLES[message.confidence],
              )}
            >
              {message.confidence} confidence
            </Badge>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" /> Copy
              </>
            )}
          </button>
        </div>
      )}

      {!isUser && message.sources && message.sources.length > 0 && (
        <div className="flex max-w-[80%] flex-col gap-2 px-1">
          <p className="text-xs font-medium text-muted-foreground">Sources</p>
          {message.sources.map((source) => (
            <div
              key={`${source.documentId}-${source.preview.slice(0, 20)}`}
              className="rounded-md border p-2 text-xs"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="font-medium">{source.title}</span>
                <span className="shrink-0 text-muted-foreground">
                  score {source.score.toFixed(2)}
                </span>
              </div>
              <p className="text-muted-foreground">{source.preview}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
