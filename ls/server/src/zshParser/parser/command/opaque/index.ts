import type { OpaqueCommandNode } from '../../../ast';
import { findDelimitedTokenEnd } from '../../../source/delimitedTokenEnd';
import { enclosingRange } from '../../../source/enclosingRange';
import { findLineBoundaryIndex } from '../../../source/lineBoundaryIndex';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { textForRange } from '../../../source/textForRange';
import { isOperator } from '../../../token';
import type { ReadWord, RedirectOwner } from '../../readers';
import { readTrailingRedirects } from '../../redirect';
import { advanceState, currentToken, tokenSlice } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import type { NodeResult, ReadInput } from '../../state/types';

export function parseOpaqueCommandIfStart({
  startState,
  redirectOwner,
  readWord,
}: ReadInput<{
  readonly redirectOwner: RedirectOwner;
  readonly readWord: ReadWord;
}>): NodeResult<OpaqueCommandNode> | null {
  const open = currentToken(startState);

  if (!isOperator(open, 'conditionStart') && !isOperator(open, 'arithmeticStart')) {
    return null;
  }

  const condition = isOperator(open, 'conditionStart');
  const endIndex = findDelimitedTokenEnd({
    source: startState.source,
    index: startState.index,
    kind: condition ? 'condition' : 'arithmetic',
  });
  const next =
    endIndex === null
      ? {
          ...addDiagnostic({
            parseState: startState,
            kind: condition ? 'missingConditionEnd' : 'missingArithmeticEnd',
            message: condition
              ? 'Missing closing ]] for condition command'
              : 'Missing closing )) for arithmetic command',
            tokens: [open],
          }),
          index: findLineBoundaryIndex(startState.source.tokens, startState.index + 1),
        }
      : advanceState(startState, endIndex - startState.index + 1);
  const post =
    endIndex !== null
      ? readTrailingRedirects({ startState: next, readWord, owner: redirectOwner })
      : { nextState: next, redirects: [] };
  const tokens = tokenSlice(post.nextState, { start: startState.index });

  const headerRange = rangeFromTokens(tokens, open.range);
  const range = enclosingRange(headerRange, post.redirects);

  return {
    node: {
      kind: 'opaqueCommand',
      syntax: condition ? 'condition' : 'arithmetic',
      range,
      outerSyntax: {
        raw:
          range.end.offset === headerRange.end.offset
            ? tokens.map((token) => token.value).join('')
            : textForRange(startState.source.tokens, range),
        delimiters: {
          open: open.range,
          close: endIndex === null ? null : startState.source.tokens[endIndex].range,
        },
        postBodyRedirects: post.redirects,
      },
    },
    nextState: post.nextState,
  };
}
