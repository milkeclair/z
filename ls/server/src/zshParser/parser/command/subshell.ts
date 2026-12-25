import type { SubshellCommandNode } from '../../ast';
import type { Token } from '../../lexer';
import { isOperator } from '../../lexer/token';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import type { ParserContext } from '../context';
import { readPostCommandRedirects } from '../redirect';
import type { NodeResult, ParseState } from '../state';
import { addDiagnostic, advanceState, currentToken, skipTrivia, tokenSlice } from '../state';

export function parseSubshellCommand({
  state,
  context,
  readPostBodyRedirects,
}: {
  readonly state: ParseState;
  readonly context: ParserContext;
  readonly readPostBodyRedirects: boolean;
}): NodeResult<SubshellCommandNode> {
  const openParen = currentToken(state);
  const startIndex = state.index;
  const body = context.parseNestedList(advanceState(state), isSubshellEnd);
  const closeState = skipTrivia(body.state);
  const closeToken = currentToken(closeState);

  if (isOperator(closeToken, 'rightParen')) {
    const nextState = advanceState(closeState);
    const postBodyRedirects = readPostBodyRedirects
      ? readPostCommandRedirects(nextState, context.readWord)
      : {
          redirects: [],
          state: nextState,
        };
    const tokens = tokenSlice(postBodyRedirects.state, startIndex, postBodyRedirects.state.index);

    return {
      node: {
        kind: 'subshellCommand',
        range: enclosingRange(
          rangeFromTokens(tokens, openParen.range),
          postBodyRedirects.redirects,
        ),
        parentheses: { open: openParen.range, close: closeToken.range },
        body: body.node,
        postBodyRedirects: postBodyRedirects.redirects,
      },
      state: postBodyRedirects.state,
    };
  } else {
    const diagnosed = addDiagnostic({
      state: closeState,
      kind: 'missingClosingParen',
      message: 'Missing closing parenthesis for subshell command',
      tokens: [openParen],
    });
    const tokens = tokenSlice(diagnosed, startIndex, diagnosed.index);

    return {
      node: {
        kind: 'subshellCommand',
        range: rangeFromTokens(tokens, openParen.range),
        parentheses: { open: openParen.range, close: null },
        body: body.node,
        postBodyRedirects: [],
      },
      state: diagnosed,
    };
  }
}

function isSubshellEnd(token: Token): boolean {
  return token.kind === 'eof' || isOperator(token, 'rightParen');
}
