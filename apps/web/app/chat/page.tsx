'use client';

import { useEffect, useState } from 'react';
import type { ConversationMessage, ConversationSummary } from '@agentcrm/types';
import { useAuth } from '@/lib/auth-context';
import {
  listConversations,
  getConversation,
  sendMessage,
  regenerateLastMessage,
  renameConversation,
  deleteConversation,
  ApiError,
} from '@/lib/api-client';
import { AppShell } from '@/components/app-shell';
import { ConversationSidebar } from '@/components/chat/conversation-sidebar';
import { ChatThread } from '@/components/chat/chat-thread';

/**
 * The AI Chat Assistant page (Sprint 11) — a two-pane layout (list +
 * thread), single client component. After every send/regenerate call,
 * the full conversation is re-fetched from the server rather than
 * patched locally — the server's persisted state is always the source
 * of truth (see README.md "AI Chat Assistant §Frontend re-fetch, not
 * local patching"), which is what keeps a failed generation, a
 * regenerate, and a brand-new conversation all correct without
 * duplicated bookkeeping in this component.
 */
export default function ChatPage() {
  const { session } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  // Bumped after any mutation (send/regenerate/rename/delete) to
  // re-trigger the list-loading effect below — same pattern
  // `/pipelines` uses, chosen over an imperative `useCallback` reload
  // function specifically because calling a `useCallback`-memoized
  // function directly from inside a `useEffect` body trips the
  // `react-hooks/set-state-in-effect` lint rule (it can no longer prove
  // the setState calls inside are the effect's own synchronization
  // logic); a dependency-array bump keeps the fetch declared, and its
  // setState calls scoped, entirely inside the effect itself.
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

  async function handleSend() {
    const text = input.trim();
    if (!text || isSending || !session) return;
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
        createdAt: new Date().toISOString(),
      },
    ]);
    setIsSending(true);

    try {
      const response = await sendMessage(session.accessToken, {
        conversationId: selectedId ?? undefined,
        message: text,
      });

      if (response.status === 'unavailable') {
        setError(response.message);
      }
      if (response.conversationId) {
        if (response.conversationId !== selectedId) {
          setSelectedId(response.conversationId);
        }
        await refreshThread(response.conversationId);
      }
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setIsSending(false);
    }
  }

  async function handleRetry() {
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
        />
      </div>
    </AppShell>
  );
}
