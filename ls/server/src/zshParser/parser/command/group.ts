import type { AlwaysClauseNode, GroupCommandNode } from '../../ast';
import type { Token } from '../../lexer';
import { isOperator } from '../../lexer/token';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import type { ParserContext } from '../context';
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
  readPostBodyRedirects,
}: {
  readonly state: ParseState;
  readonly context: ParserContext;
  readonly readPostBodyRedirects: boolean;
}): NodeResult<GroupCommandNode> {
  const openBrace = currentToken(state);
  const startIndex = state.index;
  const body = context.parseNestedList(advanceState(state), isGroupEnd);
  const closeState = skipTrivia(body.state);
  const closeToken = currentToken(closeState);

  if (isOperator(closeToken, 'rightBrace')) {
    const nextState = advanceState(closeState);
    const always = readAlwaysClause({
      state: nextState,
      context,
      readPostBodyRedirects,
    });
    const postBodyRedirects = readPostBodyRedirects
      ? readPostCommandRedirects(always.state, context.readWord)
      : {
          redirects: [],
          state: always.state,
        };
    const tokens = tokenSlice(postBodyRedirects.state, startIndex, postBodyRedirects.state.index);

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
      state: postBodyRedirects.state,
    };
  } else {
    const diagnosed = addDiagnostic({
      state: closeState,
      kind: 'missingClosingBrace',
      message: 'Missing closing brace for group command',
      tokens: [openBrace],
    });
    const tokens = tokenSlice(diagnosed, startIndex, diagnosed.index);

    return {
      node: {
        kind: 'groupCommand',
        range: rangeFromTokens(tokens, openBrace.range),
        braces: { open: openBrace.range, close: null },
        body: body.node,
        always: null,
        postBodyRedirects: [],
      },
      state: diagnosed,
    };
  }
}

function isGroupEnd(token: Token): boolean {
  return token.kind === 'eof' || isOperator(token, 'rightBrace');
}

function readAlwaysClause({
  state,
  context,
  readPostBodyRedirects,
}: {
  readonly state: ParseState;
  readonly context: ParserContext;
  readonly readPostBodyRedirects: boolean;
}): NodeResult<AlwaysClauseNode | null> {
  const current = skipInlineTrivia(state);
  const token = currentToken(current);

  if (token.kind !== 'word' || token.quoteKind !== 'none' || token.value !== 'always') {
    return {
      node: null,
      state,
    };
  } else {
    const bodyState = skipCommandTerm(advanceState(current));
    const bodyStart = currentToken(bodyState);

    if (!isOperator(bodyStart, 'leftBrace')) {
      return {
        node: null,
        state,
      };
    } else {
      const body = context.parseNestedCommand(bodyState, readPostBodyRedirects);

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
        state: body.state,
      };
    }
  }
}
