import type { AlwaysClauseNode, GroupCommandNode } from '../../ast';
import type { Token } from '../../lexer';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { isOperator } from '../../token';
import type { CommandReaders, RedirectOwner } from '../readers';
import { readPostCommandRedirects } from '../redirect';
import type { NodeResult, ParseState } from '../state';
import {
  addDiagnostic,
  advanceState,
  currentToken,
  skipInlineTrivia,
  skipTrivia,
  tokenSlice,
} from '../state';
import { skipCommandTerm } from './term';

export function parseGroupCommand({
  state,
  context,
  redirectOwner,
}: {
  readonly state: ParseState;
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}): NodeResult<GroupCommandNode> {
  const openBrace = currentToken(state);
  const startIndex = state.index;
  const body = context.parseNestedList(advanceState(state), isGroupEnd);
  const closeState = skipTrivia(body.nextState);
  const closeToken = currentToken(closeState);

  if (isOperator(closeToken, 'rightBrace')) {
    const nextState = advanceState(closeState);
    const always = readAlwaysClause({
      state: nextState,
      context,
      redirectOwner,
    });
    const postBodyRedirects = readPostCommandRedirects({
      state: always.nextState,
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
        braces: { open: openBrace.range, close: closeToken.range },
        body: body.node,
        always: always.node,
        postBodyRedirects: postBodyRedirects.redirects,
      },
      nextState: postBodyRedirects.nextState,
    };
  } else {
    const diagnosed = addDiagnostic({
      state: closeState,
      kind: 'missingClosingBrace',
      message: 'Missing closing brace for group command',
      tokens: [openBrace],
    });
    const tokens = tokenSlice(diagnosed, { start: startIndex });

    return {
      node: {
        kind: 'groupCommand',
        range: rangeFromTokens(tokens, openBrace.range),
        braces: { open: openBrace.range, close: null },
        body: body.node,
        always: null,
        postBodyRedirects: [],
      },
      nextState: diagnosed,
    };
  }
}

function isGroupEnd(token: Token): boolean {
  return token.kind === 'eof' || isOperator(token, 'rightBrace');
}

function readAlwaysClause({
  state,
  context,
  redirectOwner,
}: {
  readonly state: ParseState;
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}): NodeResult<AlwaysClauseNode | null> {
  const current = skipInlineTrivia(state);
  const token = currentToken(current);

  if (token.kind !== 'word' || token.quoteKind !== 'none' || token.value !== 'always') {
    return {
      node: null,
      nextState: state,
    };
  } else {
    const bodyState = skipCommandTerm(advanceState(current));
    const bodyStart = currentToken(bodyState);

    if (!isOperator(bodyStart, 'leftBrace')) {
      return {
        node: null,
        nextState: state,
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
