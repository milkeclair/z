import type { AlwaysClauseNode, GroupCommandNode } from '../../ast';
import type { Token } from '../../lexer';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { isOperator } from '../../token';
import type { CommandReaders, RedirectOwner } from '../readers';
import { readTrailingRedirects } from '../redirect/trailing';
import { tokenCursor } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import { skipCommandTerm } from '../state/skipCommandTerm';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ReadInput } from '../state/types';

export function parseGroupCommand({
  startState,
  context,
  redirectOwner,
}: ReadInput<{
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}>): NodeResult<GroupCommandNode> {
  const openBrace = tokenCursor(startState).token;
  const startIndex = startState.index;
  const body = context.parseNestedList(tokenCursor(startState).advance(), isGroupEnd);
  const closeState = skipTrivia(body.nextState);
  const closeToken = tokenCursor(closeState).token;

  if (isOperator(closeToken, 'rightBrace')) {
    const nextState = tokenCursor(closeState).advance();
    const always = readAlwaysClause({
      startState: nextState,
      context,
      redirectOwner,
    });
    const postBodyRedirects = readTrailingRedirects({
      startState: always.nextState,
      readWord: context.readWord,
      owner: redirectOwner,
    });
    const tokens = tokenCursor(postBodyRedirects.nextState).consumed({ start: startIndex });

    return {
      node: {
        kind: 'groupCommand',
        range: enclosingRange(rangeFromTokens(tokens, openBrace.range), [
          ...postBodyRedirects.redirects,
          ...(always.node ? [always.node] : []),
        ]),
        outerSyntax: {
          braces: { open: openBrace.range, close: closeToken.range },
          postBodyRedirects: postBodyRedirects.redirects,
        },
        body: body.node,
        always: always.node,
      },
      nextState: postBodyRedirects.nextState,
    };
  } else {
    const diagnosed = addDiagnostic({
      parseState: closeState,
      kind: 'missingClosingBrace',
      message: 'Missing closing brace for group command',
      tokens: [openBrace],
    });
    const tokens = tokenCursor(diagnosed).consumed({ start: startIndex });

    return {
      node: {
        kind: 'groupCommand',
        range: rangeFromTokens(tokens, openBrace.range),
        outerSyntax: {
          braces: { open: openBrace.range, close: null },
          postBodyRedirects: [],
        },
        body: body.node,
        always: null,
      },
      nextState: diagnosed,
    };
  }
}

function isGroupEnd(token: Token): boolean {
  return token.kind === 'eof' || isOperator(token, 'rightBrace');
}

function readAlwaysClause({
  startState,
  context,
  redirectOwner,
}: ReadInput<{
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}>): NodeResult<AlwaysClauseNode | null> {
  const current = skipTrivia(startState, 'inline');
  const position = tokenCursor(current);
  const token = position.token;

  if (token.kind !== 'word' || token.quoteKind !== 'none' || token.value !== 'always') {
    return {
      node: null,
      nextState: startState,
    };
  } else {
    const bodyState = skipCommandTerm(position.advance());
    const bodyStart = tokenCursor(bodyState).token;

    if (!isOperator(bodyStart, 'leftBrace')) {
      return {
        node: null,
        nextState: startState,
      };
    } else {
      const body = context.parseNestedCommand(bodyState, redirectOwner);

      if (body.node.kind !== 'groupCommand' && body.node.kind !== 'unknown') {
        throw new Error('Expected group or partial unknown for always body');
      }

      return {
        node: {
          kind: 'alwaysClause',
          range: {
            start: token.range.start,
            end: body.node.range.end,
          },
          keyword: token.range,
          body: body.node,
        },
        nextState: body.nextState,
      };
    }
  }
}
