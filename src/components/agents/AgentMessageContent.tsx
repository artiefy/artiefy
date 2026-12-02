'use client';

import { createContext, use, useMemo } from 'react';

import dynamic from 'next/dynamic';

/** Only chats that actually contain code load the syntax highlighter. */
const AgentCodeBlock = dynamic(
  () => import('~/components/agents/AgentCodeBlock'),
  {
    loading: () => (
      <div className="h-20 animate-pulse rounded-xl bg-white/[0.04]" />
    ),
  }
);

interface MessageSegment {
  kind: 'text' | 'code';
  /** Fence info string for code segments, null otherwise. */
  language: string | null;
  content: string;
}

/**
 * Matches a fenced block. The closing fence is optional so an answer that was
 * cut mid-block still renders as code instead of leaking its backticks.
 */
const CODE_FENCE = /```([\w+#.-]*)[ \t]*\r?\n?([\s\S]*?)(?:```|$)/g;

/** Splits an agent answer into prose and fenced code blocks, in order. */
export function parseMessageSegments(text: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  const fence = new RegExp(CODE_FENCE.source, CODE_FENCE.flags);
  let lastIndex = 0;
  let match = fence.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: 'text',
        language: null,
        content: text.slice(lastIndex, match.index),
      });
    }

    segments.push({
      kind: 'code',
      language: match[1] || null,
      content: match[2].replace(/\s+$/, ''),
    });

    lastIndex = fence.lastIndex;
    match = fence.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({
      kind: 'text',
      language: null,
      content: text.slice(lastIndex),
    });
  }

  return segments.filter((segment) => segment.content.trim().length > 0);
}

/** Whether an answer carries code, so its bubble can claim more width. */
export function messageHasCode(text: string): boolean {
  return text.includes('```');
}

/**
 * Lets an answer's highlighted options (`==texto==`) send themselves as the
 * person's next message. A context rather than a prop: the bubble reaches
 * this component through `AgentRevealedContent`, which knows nothing about
 * sending, and context crosses the portal the chat panel renders into.
 */
export interface AgentOptionsContextValue {
  onSelect: (option: string) => void;
  /** True while a reply is in flight or the composer is blocked. */
  disabled: boolean;
}

export const AgentOptionsContext =
  createContext<AgentOptionsContextValue | null>(null);

/** `==Opción==`, never across lines. Artie only uses `==` for options. */
const OPTION_MARK = /==([^=\n]+?)==/g;

interface OptionSegment {
  kind: 'text' | 'option';
  content: string;
}

/** Splits prose into plain runs and the tappable options marked with `==`. */
export function parseOptionSegments(text: string): OptionSegment[] {
  const segments: OptionSegment[] = [];
  const mark = new RegExp(OPTION_MARK.source, OPTION_MARK.flags);
  let lastIndex = 0;
  let match = mark.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: 'text',
        content: text.slice(lastIndex, match.index),
      });
    }
    const option = match[1]!.trim();
    if (option) segments.push({ kind: 'option', content: option });
    lastIndex = mark.lastIndex;
    match = mark.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({ kind: 'text', content: text.slice(lastIndex) });
  }

  // A half-revealed option (`==Crea` mid typewriter) or a stray mark never
  // shows its equals signs.
  return segments.map((segment) =>
    segment.kind === 'text'
      ? { ...segment, content: segment.content.replaceAll('==', '') }
      : segment
  );
}

const PROSE_CLASS =
  'text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground';

/** One prose run, with its options rendered as chips. */
function AgentProse({ text }: { text: string }) {
  const options = use(AgentOptionsContext);

  if (!text.includes('==')) {
    return <p className={PROSE_CLASS}>{text}</p>;
  }

  return (
    <p className={PROSE_CLASS}>
      {parseOptionSegments(text).map((segment, index) =>
        segment.kind === 'text' ? (
          segment.content
        ) : options ? (
          <button
            key={`option-${index}`}
            type="button"
            disabled={options.disabled}
            onClick={() => options.onSelect(segment.content)}
            className="artie-option-chip"
          >
            {segment.content}
          </button>
        ) : (
          <span key={`option-${index}`} className="artie-option-chip">
            {segment.content}
          </span>
        )
      )}
    </p>
  );
}

interface AgentMessageContentProps {
  text: string;
  /** Answering agent colour, passed down to the code blocks. */
  accent: string;
}

/**
 * Renders an agent answer: prose stays plain text with the model's own line
 * breaks, options marked with `==` become tappable chips, and every fenced
 * block becomes its own card with a copy button.
 */
export function AgentMessageContent({
  text,
  accent,
}: AgentMessageContentProps) {
  const segments = useMemo(() => parseMessageSegments(text), [text]);

  if (!messageHasCode(text)) {
    return <AgentProse text={text} />;
  }

  return (
    <div className="space-y-2">
      {segments.map((segment, index) =>
        segment.kind === 'code' ? (
          <AgentCodeBlock
            key={`code-${index}`}
            code={segment.content}
            language={segment.language}
            accent={accent}
          />
        ) : (
          <AgentProse key={`text-${index}`} text={segment.content.trim()} />
        )
      )}
    </div>
  );
}

export default AgentMessageContent;
