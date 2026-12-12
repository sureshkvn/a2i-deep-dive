import type { ReactNode } from 'react';
import { createComponentImplementation } from '@a2ui/react';
import { TextApi } from '@a2ui/web_core/v1_0';

/**
 * The basic catalog's Text supports "simple Markdown". This renderer handles
 * the subset the spike uses (`## heading`, `**bold**`) and never injects HTML.
 */
export const Text = createComponentImplementation(TextApi, ({ props }) => {
  const text = typeof props.text === 'string' ? props.text : props.text == null ? '' : String(props.text);
  if (!text.trim()) return null;
  const variant = props.variant === 'caption' ? 'cp-text-caption' : 'cp-text-body';
  return <div className={`cp-text ${variant}`}>{text.split('\n').map((line, i) => renderLine(line, i))}</div>;
});

function renderLine(line: string, key: number): ReactNode {
  const heading = /^(#{1,3})\s+(.*)$/.exec(line);
  if (heading) {
    const level = heading[1]!.length;
    const content = inline(heading[2]!);
    return level === 1 ? <h1 key={key}>{content}</h1> : level === 2 ? <h2 key={key}>{content}</h2> : <h3 key={key}>{content}</h3>;
  }
  return <p key={key}>{inline(line)}</p>;
}

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}
