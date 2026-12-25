import { appendItems, collectArray } from '../../../util/collections';
import { again, done, loop } from '../../../util/loop';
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
    index: 0,
    rawOffset: 0,
    start,
    end,
    collected: [],
  });
  const raw = parts.map(rawFromWordPart).join('');

  return {
    kind: 'word',
    range: rangeFromWordParts(parts) ?? rangeWithinText(word.range, word.raw, start, end),
    raw,
    quoteKind: word.quoteKind,
    parts,
  };
}

function sliceWordParts({
  parts,
  index,
  rawOffset,
  start,
  end,
  collected,
}: {
  readonly parts: readonly WordPartNode[];
  readonly index: number;
  readonly rawOffset: number;
  readonly start: number;
  readonly end: number;
  readonly collected: readonly WordPartNode[];
}): readonly WordPartNode[] {
  const initial = { index, offset: rawOffset, parts: collectArray(collected) };

  return loop<typeof initial, readonly WordPartNode[]>(initial, (current) => {
    const part = parts[current.index];

    if (!part || current.offset >= end) {
      return done(current.parts);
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
      parts: sliced ? appendItems(current.parts, sliced) : current.parts,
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
      range: rangeWithinText(part.range, part.value, start, end),
      value: part.value.slice(start, end),
    };
  } else {
    return {
      kind: 'stringLiteral',
      range: rangeWithinText(part.range, raw, start, end),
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
