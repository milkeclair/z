import { again, done, loop } from '../../../../util/loop';
import { pushStack, stackValues } from '../../../../util/stack';
import type { StringLiteralNode, WordPartNode } from '../../../ast';
import { createTextRangeIndex } from '../../../source/textRangeIndex';
import { readExpansion } from './expansion';
import type {
  ActiveQuote,
  IndexedWordSource,
  WordPartInput,
  WordPartProgress,
  WordPartScan,
} from './types';

export function createWordParts(input: WordPartInput): readonly WordPartNode[] {
  const scan: WordPartScan = {
    ...input,
    source: {
      text: input.source.text,
      rangeAt: createTextRangeIndex(input.source.range.start, input.source.text),
    },
  };
  const initial: WordPartProgress = {
    index: 0,
    literalStart: 0,
    quote: 'none',
    parts: null,
  };

  const progress = loop(initial, (current) =>
    current.index < scan.source.text.length ? again(readWordPart(scan, current)) : done(current),
  );

  const parts =
    progress.literalStart < progress.index || !progress.parts
      ? pushStack(
          literalNode({ source: scan.source, start: progress.literalStart, end: progress.index }),
          progress.parts,
        )
      : progress.parts;

  return Array.from(stackValues(parts)).toReversed();
}

function readWordPart(input: WordPartScan, progress: WordPartProgress): WordPartProgress {
  const { text } = input.source;
  const { index, quote } = progress;
  const literalEnd = input.hints?.literalEnds?.get(index);

  if (literalEnd !== undefined) {
    return { ...progress, index: Math.min(literalEnd, text.length) };
  }

  const char = text[index];

  if (isEscape({ text, index, quote })) {
    return { ...progress, index: Math.min(index + 2, text.length) };
  } else if (quote === 'single' || quote === 'dollarSingle') {
    return { ...progress, index: index + 1, quote: char === "'" ? 'none' : quote };
  } else if (char === '"') {
    return { ...progress, index: index + 1, quote: quote === 'double' ? 'none' : 'double' };
  } else if (quote === 'none' && char === "'") {
    return { ...progress, index: index + 1, quote: 'single' };
  } else if (quote === 'none' && text.startsWith("$'", index)) {
    return { ...progress, index: index + 2, quote: 'dollarSingle' };
  } else {
    return readExpansionPart(input, progress);
  }
}

function readExpansionPart(input: WordPartScan, progress: WordPartProgress): WordPartProgress {
  const { index, literalStart, quote, parts } = progress;
  const expansion = readExpansion({
    source: input.source,
    context: input.context,
    processStarts: input.hints?.processStarts,
    index,
    quote,
  });

  if (expansion) {
    const before =
      literalStart < index
        ? pushStack(literalNode({ source: input.source, start: literalStart, end: index }), parts)
        : parts;

    return {
      ...progress,
      index: expansion.nextIndex,
      literalStart: expansion.nextIndex,
      parts: pushStack(expansion.node, before),
    };
  } else {
    return { ...progress, index: index + 1 };
  }
}

function isEscape({
  text,
  index,
  quote,
}: {
  readonly text: string;
  readonly index: number;
  readonly quote: ActiveQuote;
}): boolean {
  if (text[index] !== '\\' || quote === 'single') {
    return false;
  } else if (quote === 'double') {
    const next = text[index + 1];

    return next === '$' || next === '`' || next === '"' || next === '\\' || next === '\n';
  } else {
    return true;
  }
}

function literalNode({
  source,
  start,
  end,
}: {
  readonly source: IndexedWordSource;
  readonly start: number;
  readonly end: number;
}): StringLiteralNode {
  return {
    kind: 'stringLiteral',
    range: source.rangeAt(start, end),
    value: source.text.slice(start, end),
  };
}
