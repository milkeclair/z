import type { SubshellCommandNode } from '../../ast';
import type { Token } from '../../lexer';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { isOperator } from '../../token';
import type { CommandReaders, RedirectOwner } from '../readers';
import { readTrailingRedirects } from '../redirect/trailing';
import { advanceState, currentToken, tokenSlice } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ReadInput } from '../state/types';

export function parseSubshellCommand({
  startState,
  context,
  redirectOwner,
}: ReadInput<{
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}>): NodeResult<SubshellCommandNode> {
  const openParen = currentToken(startState);
  const startIndex = startState.index;
  const body = context.parseNestedList(advanceState(startState), isSubshellEnd);
  const closeState = skipTrivia(body.nextState);
  const closeToken = currentToken(closeState);

  if (isOperator(closeToken, 'rightParen')) {
    const nextState = advanceState(closeState);
    const postBodyRedirects = readTrailingRedirects({
      startState: nextState,
      readWord: context.readWord,
      owner: redirectOwner,
    });
    const tokens = tokenSlice(postBodyRedirects.nextState, { start: startIndex });

    return {
      node: {
        kind: 'subshellCommand',
        range: enclosingRange(
          rangeFromTokens(tokens, openParen.range),
          postBodyRedirects.redirects,
        ),
        outerSyntax: {
          parentheses: { open: openParen.range, close: closeToken.range },
          postBodyRedirects: postBodyRedirects.redirects,
        },
        body: body.node,
      },
      nextState: postBodyRedirects.nextState,
    };
  } else {
    const diagnosed = addDiagnostic({
      parseState: closeState,
      kind: 'missingClosingParen',
      message: 'Missing closing parenthesis for subshell command',
      tokens: [openParen],
    });
    const tokens = tokenSlice(diagnosed, { start: startIndex });

    return {
      node: {
        kind: 'subshellCommand',
        range: rangeFromTokens(tokens, openParen.range),
        outerSyntax: {
          parentheses: { open: openParen.range, close: null },
          postBodyRedirects: [],
        },
        body: body.node,
      },
      nextState: diagnosed,
    };
  }
}

function isSubshellEnd(token: Token): boolean {
  return token.kind === 'eof' || isOperator(token, 'rightParen');
}
