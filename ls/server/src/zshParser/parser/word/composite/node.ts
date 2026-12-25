import { addValue, makeMap, makeSet, setEntry } from '../../../../util/collections';
import type { WordNode } from '../../../ast';
import type { QuoteKind, Token } from '../../../lexer';
import { mergeQuoteKinds } from '../../../lexer/token/quoteKind';
import { rangeFromTokens } from '../../range';
import { createWordParts } from '../part';
import type { WordContext } from '../part/types';

export function createCompositeWordNode(
  tokens: readonly Token[],
  context: WordContext = {},
): WordNode {
  const raw = tokens.map((token) => token.value).join('');
  const offsets = tokens.reduce(
    (previous, token) => {
      const end = previous.offset + token.value.length;

      return {
        offset: end,
        literalEnds:
          token.kind === 'comment' || token.kind === 'hereDocBody' || token.kind === 'hereDocEnd'
            ? setEntry(previous.literalEnds, previous.offset, end)
            : previous.literalEnds,
        processStarts:
          token.kind === 'word' && token.value === '='
            ? addValue(previous.processStarts, previous.offset)
            : previous.processStarts,
      };
    },
    {
      offset: 0,
      literalEnds: makeMap<number, number>(),
      processStarts: makeSet<number>(),
    },
  );
  const literalEnds = new Map(offsets.literalEnds);
  const processStarts = new Set(offsets.processStarts);

  const quoteKind = compositeQuoteKind(tokens);
  const range = rangeFromTokens(tokens);

  return {
    kind: 'word',
    range,
    raw,
    quoted: quoteKind !== 'none',
    quoteKind,
    parts: createWordParts({
      literalEnds,
      processStarts,
      ...context,
      text: raw,
      range,
      start: 0,
      end: raw.length,
      quoted: quoteKind !== 'none',
      quoteKind,
    }),
  };
}

function compositeQuoteKind(tokens: readonly Token[]): QuoteKind {
  return tokens.reduce<QuoteKind>(
    (quoteKind, token) =>
      token.kind === 'word' ? mergeQuoteKinds(quoteKind, token.quoteKind) : quoteKind,
    'none',
  );
}
