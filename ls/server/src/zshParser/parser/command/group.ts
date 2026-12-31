import type { AlwaysClauseNode, GroupCommandNode } from '../../ast';
import type { Token } from '../../lexer';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { isOperator } from '../../token';
import type { CommandReaders, RedirectOwner } from '../readers';
import { readTrailingRedirects } from '../redirect/trailing';
import { advanceState, currentToken, tokenSlice } from '../state/cursor';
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
  const openBrace = currentToken(startState);
  const startIndex = startState.index;
  const body = context.parseNestedList(advanceState(startState), isGroupEnd);
  const closeState = skipTrivia(body.nextState);
  const closeToken = currentToken(closeState);

  if (isOperator(closeToken, 'rightBrace')) {
    const nextState = advanceState(closeState);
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
    const tokens = tokenSlice(postBodyRedirects.nextState, { start: startIndex });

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
    const tokens = tokenSlice(diagnosed, { start: startIndex });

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
  const token = currentToken(current);

  if (token.kind !== 'word' || token.quoteKind !== 'none' || token.value !== 'always') {
    return {
      node: null,
      nextState: startState,
    };
  } else {
    const bodyState = skipCommandTerm(advanceState(current));
    const bodyStart = currentToken(bodyState);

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
