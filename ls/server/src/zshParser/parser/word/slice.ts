import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackInsertionOrder } from '../../../util/stack';
import type { WordNode, WordPartNode } from '../../ast';
import type { SourceRange } from '../../source/location';
import { rangeWithinText } from '../../source/rangeWithinText';

export function sliceWord({
  word,
  start,
  end,
}: {
  readonly word: WordNode;
  readonly start: number;
  readonly end: number;
}): WordNode {
  const parts = sliceWordParts({
    parts: word.parts,
    start,
    end,
  });
  const raw = parts.map(partRawText).join('');

  return {
    kind: 'word',
    range:
      wordPartsRange(parts) ??
      rangeWithinText({ range: word.range, text: word.raw }, { start, end }),
    raw,
    quoteKind: word.quoteKind,
    parts,
  };
}

function sliceWordParts({
  parts,
  start,
  end,
}: {
  readonly parts: readonly WordPartNode[];
  readonly start: number;
  readonly end: number;
}): readonly WordPartNode[] {
  const initial: {
    readonly index: number;
    readonly offset: number;
    readonly parts: Stack<WordPartNode> | null;
  } = { index: 0, offset: 0, parts: null };

  return loop<typeof initial, readonly WordPartNode[]>(initial, (current) => {
    const part = parts[current.index];

    if (!part || current.offset >= end) {
      return done(stackInsertionOrder(current.parts));
    }

    const raw = partRawText(part);
    const sliced = sliceWordPart({
      part,
      raw,
      start: Math.max(start, current.offset) - current.offset,
      end: Math.min(end, current.offset + raw.length) - current.offset,
    });

    return again({
      index: current.index + 1,
      offset: current.offset + raw.length,
      parts: sliced ? pushStack(sliced, current.parts) : current.parts,
    });
  });
}

function sliceWordPart({
  part,
  raw,
  start,
  end,
}: {
  readonly part: WordPartNode;
  readonly raw: string;
  readonly start: number;
  readonly end: number;
}): WordPartNode | null {
  if (end <= start) {
    return null;
  } else if (start === 0 && end === raw.length) {
    return part;
  } else {
    return {
      kind: 'stringLiteral',
      range: rangeWithinText({ range: part.range, text: raw }, { start, end }),
      value: raw.slice(start, end),
    };
  }
}

function wordPartsRange(parts: readonly WordPartNode[]): SourceRange | null {
  const first = parts[0];
  const last = parts[parts.length - 1];

  if (!first || !last) {
    return null;
  } else {
    return {
      start: first.range.start,
      end: last.range.end,
    };
  }
}

function partRawText(part: WordPartNode): string {
  if (part.kind === 'stringLiteral') {
    return part.value;
  } else if (part.kind === 'variableReference') {
    return `${part.sigil}${part.name.value}`;
  } else {
    return part.raw;
  }
}
