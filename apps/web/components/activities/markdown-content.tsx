'use client';

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';

const COLLAPSE_THRESHOLD = 240;

// No Tailwind Typography plugin in this project (see globals.css) — these
// are hand-mapped element styles instead of `prose` classes, matching the
// app's existing plugin-free Tailwind usage everywhere else.
const MARKDOWN_COMPONENTS = {
  p: (props: React.ComponentProps<'p'>) => (
    <p className="my-1 leading-relaxed" {...props} />
  ),
  ul: (props: React.ComponentProps<'ul'>) => (
    <ul className="my-1 list-disc pl-5" {...props} />
  ),
  ol: (props: React.ComponentProps<'ol'>) => (
    <ol className="my-1 list-decimal pl-5" {...props} />
  ),
  li: (props: React.ComponentProps<'li'>) => (
    <li className="my-0.5" {...props} />
  ),
  a: (props: React.ComponentProps<'a'>) => (
    <a
      className="underline hover:text-foreground"
      target="_blank"
      rel="noreferrer"
      {...props}
    />
  ),
  code: (props: React.ComponentProps<'code'>) => (
    <code className="rounded bg-muted px-1 py-0.5 text-[0.85em]" {...props} />
  ),
};

/** Renders Activity `content` as markdown (notes/meeting write-ups are
 * often bulleted or bolded — see the sprint's "Support markdown
 * rendering for notes" requirement). `react-markdown` renders to real
 * React elements rather than `dangerouslySetInnerHTML`, so this is safe
 * against arbitrary user-authored content by construction — no HTML
 * sanitization step needed.
 *
 * `expandable` clamps long content behind a "Show more" toggle — sized
 * by raw character count rather than measured rendered height, which is
 * an approximation (markdown syntax characters don't map 1:1 to
 * rendered characters) but avoids a DOM-measurement dependency for a
 * cosmetic threshold. */
export function MarkdownContent({
  content,
  expandable = false,
  className,
}: {
  content: string;
  expandable?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const isLong = expandable && content.length > COLLAPSE_THRESHOLD;
  const showClamped = isLong && !expanded;

  return (
    <div className={className}>
      <div className={`text-sm ${showClamped ? 'line-clamp-4' : ''}`}>
        <ReactMarkdown components={MARKDOWN_COMPONENTS}>
          {content}
        </ReactMarkdown>
      </div>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}
