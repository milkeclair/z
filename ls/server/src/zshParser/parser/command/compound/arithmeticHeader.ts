import { hasThreeClauses } from '../../../../zshGrammar/arithmeticFor';
import type { ArithmeticExpansionNode, IterationHeader } from '../../../ast';
import { findDelimitedTokenEnd } from '../../../source/delimitedTokenEnd';
import { findLineBoundaryIndex } from '../../../source/lineBoundaryIndex';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { currentToken, tokenSlice } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import type { ParseState, ReadTransition } from '../../state/types';

type ArithmeticHeaderResult = ReadTransition<{
  readonly header: Extract<IterationHeader, { readonly form: 'arithmetic' }>;
}>;

export function readArithmeticHeader(headerStart: ParseState): ArithmeticHeaderResult {
  const openingIndex = headerStart.index;
  const closingIndex = findDelimitedTokenEnd({
    source: headerStart.source,
    index: headerStart.index,
    kind: 'arithmetic',
  });
  const diagnosed =
    closingIndex === null
      ? addDiagnostic({
          parseState: headerStart,
          kind: 'missingArithmeticEnd',
          message: 'Missing arithmetic for closing delimiter',
          tokens: [currentToken(headerStart)],
        })
      : headerStart;
  const headerEnd = {
    ...diagnosed,
    index:
      closingIndex === null
        ? findLineBoundaryIndex(headerStart.source.tokens, headerStart.index + 1)
        : closingIndex + 1,
  };
  const tokens = tokenSlice(headerEnd, { start: openingIndex });

  const arithmetic: ArithmeticExpansionNode = {
    kind: 'arithmeticExpansion',
    range: rangeFromTokens(tokens),
    raw: tokens.map((token) => token.value).join(''),
  };
  const invalid = closingIndex !== null && !hasThreeClauses(arithmetic.raw);

  return {
    nextState: invalid
      ? addDiagnostic({
          parseState: headerEnd,
          kind: 'unexpectedToken',
          message: 'Arithmetic for requires two clause separators',
          tokens,
        })
      : headerEnd,
    header: { form: 'arithmetic', arithmetic },
  };
}
