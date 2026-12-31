import type { SubshellCommandNode } from '../../ast';
import type { Token } from '../../lexer';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { isOperator } from '../../token';
import type { CommandReaders, RedirectOwner } from '../readers';
import { readTrailingRedirects } from '../redirect/trailing';
import { tokenCursor } from '../state/cursor';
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
  const openParen = tokenCursor(startState).token;
  const startIndex = startState.index;
  const body = context.parseNestedList(tokenCursor(startState).advance(), isSubshellEnd);
  const closeState = skipTrivia(body.nextState);
  const closeToken = tokenCursor(closeState).token;

  if (isOperator(closeToken, 'rightParen')) {
    const nextState = tokenCursor(closeState).advance();
    const postBodyRedirects = readTrailingRedirects({
      startState: nextState,
      readWord: context.readWord,
      owner: redirectOwner,
    });
    const tokens = tokenCursor(postBodyRedirects.nextState).consumed({ start: startIndex });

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
    const tokens = tokenCursor(diagnosed).consumed({ start: startIndex });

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
