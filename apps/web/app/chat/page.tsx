'use client';

import { useEffect, useState } from 'react';
import type {
  AgentResponse,
  ConversationMessage,
  ConversationSummary,
} from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listConversations,
  getConversation,
  agentDecide,
  agentConfirm,
  regenerateLastMessage,
  renameConversation,
  deleteConversation,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { ConversationSidebar } from '@/components/chat/conversation-sidebar';
import { ChatThread } from '@/components/chat/chat-thread';

interface PendingConfirmation {
  tool: string;
  arguments: Record<string, unknown>;
}

/**
 * The AI Chat Assistant page (Sprint 11) — a two-pane layout (list +
 * thread), single client component. After every send/regenerate/confirm
 * call, the full conversation is re-fetched from the server rather than
 * patched locally — the server's persisted state is always the source
 * of truth (see README.md "AI Chat Assistant §Frontend re-fetch, not
 * local patching"), which is what keeps a failed generation, a
 * regenerate, and a brand-new conversation all correct without
 * duplicated bookkeeping in this component.
 *
 * Sprint 12: sending a message now calls `POST /agent/decide` instead
 * of `POST /chat` directly — a strict superset of Sprint 11's behavior
 * (the backend falls through to the exact same RAG-chat pipeline when
 * no tool applies), so a plain question still behaves identically to
 * before. The only new UI state is `pendingConfirmation`: set when the
 * model proposes a WRITE tool, cleared on Confirm (after a real
 * `POST /agent/confirm` call) or Cancel (purely local — nothing was
 * ever executed, so there's nothing to undo on the server).
 */
export default function ChatPage() {
  const { session } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null);
  // Bumped after any mutation (send/regenerate/confirm/rename/delete) to
  // re-trigger the list-loading effect below — see the Sprint 11 note
  // in this same spot for why this pattern (not a `useCallback` reload
  // function) is what satisfies the `react-hooks/set-state-in-effect`
  // lint rule.
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    async function run(accessToken: string) {
      try {
        const result = await listConversations(accessToken, { limit: 100 });
        if (!cancelled) setConversations(result.data);
      } catch {
        // The sidebar list failing to refresh isn't fatal to the current
        // conversation the user is looking at — fail silently here.
      } finally {
        if (!cancelled) setIsLoadingList(false);
      }
    }
    void run(session.accessToken);
    return () => {
      cancelled = true;
    };
  }, [session, reloadToken]);

  useEffect(() => {
    if (!session || !selectedId) return;
    let cancelled = false;
    async function run(accessToken: string, conversationId: string) {
      setIsLoadingThread(true);
      try {
        const conversation = await getConversation(accessToken, conversationId);
        if (!cancelled) setMessages(conversation.messages);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load conversation.',
          );
        }
      } finally {
        if (!cancelled) setIsLoadingThread(false);
      }
    }
    void run(session.accessToken, selectedId);
    return () => {
      cancelled = true;
    };
  }, [session, selectedId]);

  async function refreshThread(conversationId: string) {
    if (!session) return;
    const conversation = await getConversation(
      session.accessToken,
      conversationId,
    );
    setMessages(conversation.messages);
  }

  /** Shared by `handleSend` and `handleConfirmTool` — both ultimately
   * receive an `AgentResponse` and need to do the same thing with it:
   * surface an error, track a pending confirmation, or refresh the
   * thread with the finished answer. */
  async function applyAgentResponse(response: AgentResponse) {
    if (response.conversationId && response.conversationId !== selectedId) {
      setSelectedId(response.conversationId);
    }

    if (response.status === 'unavailable') {
      setError(response.message);
      if (response.conversationId) await refreshThread(response.conversationId);
      setReloadToken((t) => t + 1);
      return;
    }

    if (response.requiresConfirmation && response.decision.tool) {
      setPendingConfirmation({
        tool: response.decision.tool,
        arguments: response.decision.arguments,
      });
      await refreshThread(response.conversationId);
      setReloadToken((t) => t + 1);
      return;
    }

    setPendingConfirmation(null);
    await refreshThread(response.conversationId);
    setReloadToken((t) => t + 1);
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || isSending || !session || pendingConfirmation) return;
    setInput('');
    setError(null);

    // Optimistic bubble — replaced by the real persisted message on the
    // re-fetch below, which is why its id only needs to be unique for
    // this one render, never referenced again.
    setMessages((prev) => [
      ...prev,
      {
        id: `pending-${Date.now()}`,
        role: 'USER',
        content: text,
        sources: null,
        confidence: null,
        toolResult: null,
        createdAt: new Date().toISOString(),
      },
    ]);
    setIsSending(true);

    try {
      const response = await agentDecide(session.accessToken, {
        conversationId: selectedId ?? undefined,
        message: text,
      });
      await applyAgentResponse(response);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setIsSending(false);
    }
  }

  async function handleConfirmTool() {
    if (!pendingConfirmation || !selectedId || !session || isConfirming) return;
    setError(null);
    setIsConfirming(true);
    try {
      const response = await agentConfirm(session.accessToken, {
        conversationId: selectedId,
        tool: pendingConfirmation.tool,
        arguments: pendingConfirmation.arguments,
      });
      await applyAgentResponse(response);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setIsConfirming(false);
    }
  }

  function handleCancelTool() {
    setPendingConfirmation(null);
    setError(null);
  }

  async function handleRetry() {
    // A pending tool confirmation has its own retry surface (the
    // ToolCard's Confirm button) — the generic error banner's Retry
    // means "regenerate the last answer," which only applies once
    // nothing is awaiting confirmation.
    if (pendingConfirmation) {
      await handleConfirmTool();
      return;
    }
    if (!selectedId || !session || isSending) return;
    setError(null);
    setIsSending(true);
    try {
      const response = await regenerateLastMessage(
        session.accessToken,
        selectedId,
      );
      if (response.status === 'unavailable') {
        setError(response.message);
      }
      await refreshThread(selectedId);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setIsSending(false);
    }
  }

  function handleNewConversation() {
    setSelectedId(null);
    setMessages([]);
    setError(null);
    setPendingConfirmation(null);
  }

  async function handleRename(id: string, title: string) {
    if (!session) return;
    try {
      await renameConversation(session.accessToken, id, { title });
      setReloadToken((t) => t + 1);
    } catch {
      // Non-fatal — the sidebar simply keeps the old title on failure.
    }
  }

  async function handleDelete(id: string) {
    if (!session) return;
    try {
      await deleteConversation(session.accessToken, id);
      if (id === selectedId) handleNewConversation();
      setReloadToken((t) => t + 1);
    } catch {
      // Non-fatal — the row just stays in the list on failure.
    }
  }

  return (
    <AppShell>
      <div className="flex h-[calc(100vh-6.5rem)] gap-4">
        <ConversationSidebar
          conversations={conversations}
          selectedId={selectedId}
          isLoading={isLoadingList}
          onSelect={setSelectedId}
          onNew={handleNewConversation}
          onRename={(id, title) => void handleRename(id, title)}
          onDelete={(id) => void handleDelete(id)}
        />
        <ChatThread
          messages={messages}
          isLoadingThread={isLoadingThread}
          isSending={isSending}
          error={error}
          input={input}
          onInputChange={setInput}
          onSend={() => void handleSend()}
          onRetry={() => void handleRetry()}
          pendingConfirmation={pendingConfirmation}
          isConfirming={isConfirming}
          onConfirmTool={() => void handleConfirmTool()}
          onCancelTool={handleCancelTool}
        />
      </div>
    </AppShell>
  );
}
