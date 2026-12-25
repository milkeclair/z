import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { StringLiteralNode, WordNode, WordPartNode } from '../../ast';
import type { SourceRange } from '../../source/location';
import { rangeWithinText } from '../../source/rangeWithinText';

export function createWordNodeFromWordSlice({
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
  const raw = parts.map(rawFromWordPart).join('');

  return {
    kind: 'word',
    range:
      rangeFromWordParts(parts) ??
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
      return done(Array.from(stackValues(current.parts)).toReversed());
    }

    const length = rawFromWordPart(part).length;
    const sliced = sliceWordPart({
      part,
      start: Math.max(start, current.offset) - current.offset,
      end: Math.min(end, current.offset + length) - current.offset,
    });

    return again({
      index: current.index + 1,
      offset: current.offset + length,
      parts: sliced ? pushStack(sliced, current.parts) : current.parts,
    });
  });
}

function sliceWordPart({
  part,
  start,
  end,
}: {
  readonly part: WordPartNode;
  readonly start: number;
  readonly end: number;
}): WordPartNode | null {
  const raw = rawFromWordPart(part);

  if (end <= start) {
    return null;
  } else if (start === 0 && end === raw.length) {
    return part;
  } else if (part.kind === 'stringLiteral') {
    return {
      kind: 'stringLiteral',
      range: rangeWithinText({ range: part.range, text: part.value }, { start, end }),
      value: part.value.slice(start, end),
    };
  } else {
    return {
      kind: 'stringLiteral',
      range: rangeWithinText({ range: part.range, text: raw }, { start, end }),
      value: raw.slice(start, end),
    } satisfies StringLiteralNode;
  }
}

function rangeFromWordParts(parts: readonly WordPartNode[]): SourceRange | null {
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

function rawFromWordPart(part: WordPartNode): string {
  if (part.kind === 'stringLiteral') {
    return part.value;
  } else if (part.kind === 'variableReference') {
    return `${part.sigil}${part.name.value}`;
  } else {
    return part.raw;
  }
}
