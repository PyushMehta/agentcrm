'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { ConversationSummary } from '@agentcrm/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * The conversation list panel — new/select/rename/delete, all inline
 * (no modals). Rename toggles the title into an editable `Input` rather
 * than navigating anywhere, matching this app's "simple forms" pattern
 * elsewhere (e.g. Workflow enable/disable being a single click, not a
 * settings page).
 */
export function ConversationSidebar({
  conversations,
  selectedId,
  isLoading,
  onSelect,
  onNew,
  onRename,
  onDelete,
}: {
  conversations: ConversationSummary[];
  selectedId: string | null;
  isLoading: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  function startEdit(conversation: ConversationSummary) {
    setEditingId(conversation.id);
    setEditingTitle(conversation.title);
  }

  function commitEdit() {
    const title = editingTitle.trim();
    if (editingId && title) {
      onRename(editingId, title);
    }
    setEditingId(null);
  }

  return (
    <div className="flex w-72 shrink-0 flex-col gap-3 border-r pr-4">
      <Button onClick={onNew} className="w-full justify-start">
        <Plus className="mr-1.5 h-4 w-4" />
        New conversation
      </Button>

      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-md bg-muted/40"
              />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">
            No conversations yet.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={cn(
                  'group flex items-center gap-1 rounded-md px-2 py-2 text-sm',
                  conversation.id === selectedId
                    ? 'bg-secondary text-secondary-foreground'
                    : 'hover:bg-muted/60',
                )}
              >
                {editingId === conversation.id ? (
                  <Input
                    autoFocus
                    value={editingTitle}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onBlur={commitEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEdit();
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="h-7 flex-1"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelect(conversation.id)}
                    className="min-w-0 flex-1 truncate text-left"
                    title={conversation.title}
                  >
                    {conversation.title}
                  </button>
                )}

                {editingId !== conversation.id && (
                  <div className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => startEdit(conversation)}
                      className="rounded p-1 hover:bg-background"
                      aria-label="Rename conversation"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Delete "${conversation.title}"?`)) {
                          onDelete(conversation.id);
                        }
                      }}
                      className="rounded p-1 hover:bg-background"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
