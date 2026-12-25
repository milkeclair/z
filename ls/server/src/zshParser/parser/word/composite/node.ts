import { pushStack, type Stack, stackValues } from '../../../../util/stack';
import type { WordNode } from '../../../ast';
import type { QuoteKind, Token } from '../../../lexer';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { mergeQuoteKinds } from '../../../token/quoteKind';
import { createWordParts } from '../part';

type WordHints = {
  readonly quoteKind: QuoteKind;
  readonly literalEnds: ReadonlyMap<number, number>;
  readonly processStarts: ReadonlySet<number>;
};

type HintProgress = {
  readonly offset: number;
  readonly quoteKind: QuoteKind;
  readonly literalEnds: Stack<readonly [number, number]> | null;
  readonly processStarts: Stack<number> | null;
};

/** 字句の引用状態、展開しない断片、ファイル置換の位置を論理文字列の上に対応付ける。 */
function wordHints(tokens: readonly Token[]): WordHints {
  const hints = tokens.reduce<HintProgress>(
    (previous, token) => {
      const end = previous.offset + token.value.length;

      return {
        offset: end,
        quoteKind:
          token.kind === 'word'
            ? mergeQuoteKinds(previous.quoteKind, token.quoteKind)
            : previous.quoteKind,
        literalEnds:
          token.kind === 'comment' || token.kind === 'hereDocBody' || token.kind === 'hereDocEnd'
            ? pushStack([previous.offset, end], previous.literalEnds)
            : previous.literalEnds,
        processStarts:
          token.kind === 'word' && token.value === '='
            ? pushStack(previous.offset, previous.processStarts)
            : previous.processStarts,
      };
    },
    { offset: 0, quoteKind: 'none', literalEnds: null, processStarts: null },
  );

  return {
    quoteKind: hints.quoteKind,
    literalEnds: new Map(Array.from(stackValues(hints.literalEnds)).toReversed()),
    processStarts: new Set(Array.from(stackValues(hints.processStarts)).toReversed()),
  };
}

export function createCompositeWordNode(tokens: readonly Token[]): WordNode {
  const raw = tokens.map((token) => token.value).join('');
  const { quoteKind, literalEnds, processStarts } = wordHints(tokens);
  const range = rangeFromTokens(tokens);

  return {
    kind: 'word',
    range,
    raw,
    quoteKind,
    parts: createWordParts({
      source: { text: raw, range },
      hints: { literalEnds, processStarts },
    }),
  };
}
