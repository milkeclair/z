import { appendItems, collectArray } from '../../../../util/collections';
import { again, done, loop } from '../../../../util/loop';
import type { StringLiteralNode, WordPartNode } from '../../../ast';
import { rangeWithinText } from '../../../source/rangeWithinText';
import { readExpansion } from './expansion';
import type { ActiveQuote, WordPartInput, WordPartProgress, WordSource } from './types';

export function createWordParts(input: WordPartInput): readonly WordPartNode[] {
  const initial: WordPartProgress = {
    index: 0,
    literalStart: 0,
    quote: 'none',
    parts: collectArray(),
  };

  const progress = loop(initial, (current) =>
    current.index < input.source.text.length ? again(readWordPart(input, current)) : done(current),
  );

  if (progress.literalStart < progress.index || progress.parts.length === 0) {
    return appendItems(
      progress.parts,
      literalNode({ source: input.source, start: progress.literalStart, end: progress.index }),
    );
  } else {
    return progress.parts;
  }
}

function readWordPart(input: WordPartInput, progress: WordPartProgress): WordPartProgress {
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

function readExpansionPart(input: WordPartInput, progress: WordPartProgress): WordPartProgress {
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
        ? appendItems(parts, literalNode({ source: input.source, start: literalStart, end: index }))
        : parts;

    return {
      ...progress,
      index: expansion.nextIndex,
      literalStart: expansion.nextIndex,
      parts: appendItems(before, expansion.node),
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
  readonly source: WordSource;
  readonly start: number;
  readonly end: number;
}): StringLiteralNode {
  return {
    kind: 'stringLiteral',
    range: rangeWithinText(source.range, source.text, start, end),
    value: source.text.slice(start, end),
  };
}
