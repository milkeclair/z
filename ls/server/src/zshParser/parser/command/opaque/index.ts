import type { OpaqueCommandNode } from '../../../ast';
import { findDelimitedTokenEnd } from '../../../source/delimitedTokenEnd';
import { enclosingRange } from '../../../source/enclosingRange';
import { findLineBoundaryIndex } from '../../../source/lineBoundaryIndex';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { textForRange } from '../../../source/textForRange';
import { isOperator } from '../../../token';
import type { ReadWord, RedirectOwner } from '../../readers';
import { readPostCommandRedirects } from '../../redirect';
import type { NodeResult, ParseState } from '../../state';
import { addDiagnostic, advanceState, currentToken, tokenSlice } from '../../state';

export function parseOpaqueCommandIfStart({
  state,
  redirectOwner,
  readWord,
}: {
  readonly state: ParseState;
  readonly redirectOwner: RedirectOwner;
  readonly readWord: ReadWord;
}): NodeResult<OpaqueCommandNode> | null {
  const open = currentToken(state);

  if (!isOperator(open, 'conditionStart') && !isOperator(open, 'arithmeticStart')) {
    return null;
  }

  const condition = isOperator(open, 'conditionStart');
  const endIndex = findDelimitedTokenEnd({
    source: state.source,
    index: state.index,
    kind: condition ? 'condition' : 'arithmetic',
  });
  const next =
    endIndex === null
      ? {
          ...addDiagnostic({
            state,
            kind: condition ? 'missingConditionEnd' : 'missingArithmeticEnd',
            message: condition
              ? 'Missing closing ]] for condition command'
              : 'Missing closing )) for arithmetic command',
            tokens: [open],
          }),
          index: findLineBoundaryIndex(state.source.tokens, state.index + 1),
        }
      : advanceState(state, endIndex - state.index + 1);
  const post =
    endIndex !== null
      ? readPostCommandRedirects({ state: next, readWord, owner: redirectOwner })
      : { nextState: next, redirects: [] };
  const tokens = tokenSlice(post.nextState, { start: state.index });

  const headerRange = rangeFromTokens(tokens, open.range);
  const range = enclosingRange(headerRange, post.redirects);

  return {
    node: {
      kind: 'opaqueCommand',
      syntax: condition ? 'condition' : 'arithmetic',
      range,
      raw:
        range.end.offset === headerRange.end.offset
          ? tokens.map((token) => token.value).join('')
          : textForRange(state.source.tokens, range),
      delimiters: {
        open: open.range,
        close: endIndex === null ? null : state.source.tokens[endIndex].range,
      },
      postBodyRedirects: post.redirects,
    },
    nextState: post.nextState,
  };
}
