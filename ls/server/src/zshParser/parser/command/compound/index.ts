import type { CommandNode, CompoundCommandNode, ListNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { enclosingRange } from '../../../source/enclosingRange';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { textForRange } from '../../../source/textForRange';
import type { ParserContext } from '../../context';
import { readPostCommandRedirects } from '../../redirect';
import type { NodeResult, ParseState } from '../../state';
import { advanceState, currentToken, skipTrivia, tokenSlice } from '../../state';
import { findLineBoundaryIndex } from '../opaque/scan';
import { readCaseBody } from './case';
import { readConditionalLoopBody, readIfBody } from './conditional';
import { readIterationBody } from './iteration';
import { isWord, isWordStart, skipCommandTerm, takeKeyword } from './syntax';
import type { CompoundContents } from './types';

const reserved = ['if', 'while', 'until', 'for', 'select', 'foreach', 'repeat', 'case'];

export function isCompoundStart(token: Token): boolean {
  return token.kind === 'word' && token.quoteKind === 'none' && reserved.includes(token.value);
}

export function parseCompoundCommand({
  state,
  context,
  readPostBodyRedirects,
}: {
  readonly state: ParseState;
  readonly context: ParserContext;
  readonly readPostBodyRedirects: boolean;
}): NodeResult<CompoundCommandNode> {
  const syntax = currentToken(state).value;
  const closeWord =
    syntax === 'if' ? 'fi' : syntax === 'case' ? 'esac' : syntax === 'foreach' ? 'end' : 'done';

  if (syntax === 'repeat' && isWordStart(skipTrivia(advanceState(state)))) {
    const count = context.readWord(skipTrivia(advanceState(state)));

    if (!isWord(currentToken(skipCommandTerm(count.state)), 'do')) {
      return parseShortRepeat(state, context, readPostBodyRedirects);
    }
  }

  const result = parseCompoundWithin(state, context, readPostBodyRedirects, closeWord);

  if (result.node.keywords.close !== null || result.state.stopped) {
    return result;
  }

  const boundary = findLineBoundaryIndex(state.source.tokens, state.index);

  if (state.source.tokens[boundary]?.kind === 'eof') {
    return result;
  }

  const at = state.source.tokens[boundary] ?? state.source.eof;
  const eof: Token = { ...state.source.eof, range: { start: at.range.start, end: at.range.start } };
  const window: ParseState = {
    ...state,
    source: { ...state.source, tokens: [...state.source.tokens.slice(0, boundary), eof], eof },
  };
  const recovered = parseCompoundWithin(window, context, readPostBodyRedirects, closeWord);

  return {
    node: recovered.node,
    state: { ...recovered.state, source: state.source, index: boundary },
  };
}

function listFromCommand(command: CommandNode): ListNode {
  const range = command.range;

  return {
    kind: 'list',
    range,
    items: [
      {
        kind: 'listItem',
        range,
        terminator: null,
        sublist: {
          kind: 'sublist',
          range,
          rest: [],
          first: {
            kind: 'pipeline',
            range,
            timing: null,
            modifier: null,
            first: command,
            rest: [],
          },
        },
      },
    ],
  };
}

function parseShortRepeat(
  state: ParseState,
  context: ParserContext,
  redirects: boolean,
): NodeResult<CompoundCommandNode> {
  const keyword = currentToken(state);
  const count = context.readWord(skipTrivia(advanceState(state)));
  const result = context.parseNestedCommand(skipTrivia(count.state), false);
  const post = redirects
    ? readPostCommandRedirects(result.state, context.readWord)
    : { state: result.state, redirects: [] };
  const tokens = tokenSlice(post.state, state.index, post.state.index);

  const headerRange = rangeFromTokens(tokens, keyword.range);
  const range = enclosingRange(headerRange, [result.node, ...post.redirects]);

  return {
    node: {
      kind: 'repeatCommand',
      range,
      raw:
        range.end.offset === headerRange.end.offset
          ? tokens.map((token) => token.value).join('')
          : textForRange(state.source.tokens, range),
      keywords: { open: keyword.range, close: null },
      postBodyRedirects: post.redirects,
      count: count.node,
      body: listFromCommand(result.node),
    },
    state: post.state,
  };
}

function readCompoundContents(
  state: ParseState,
  context: ParserContext,
  open: Token,
  closeWord: string,
): NodeResult<CompoundContents> {
  switch (open.value) {
    case 'if':
      return readIfBody(state, context, open);
    case 'while':
      return readConditionalLoopBody(state, context, 'whileCommand');
    case 'until':
      return readConditionalLoopBody(state, context, 'untilCommand');
    case 'case':
      return readCaseBody(state, context);
    case 'for':
    case 'select':
    case 'foreach':
    case 'repeat':
      return readIterationBody(state, context, open.value, closeWord);
    default:
      throw new Error('Expected compound command keyword');
  }
}

function parseCompoundWithin(
  state: ParseState,
  context: ParserContext,
  redirects: boolean,
  closeWord: string,
): NodeResult<CompoundCommandNode> {
  const open = currentToken(state);
  const contents = readCompoundContents(advanceState(state), context, open, closeWord);
  const close = takeKeyword(contents.state, closeWord);
  const post = redirects
    ? readPostCommandRedirects(close.state, context.readWord)
    : { state: close.state, redirects: [] };
  const tokens = tokenSlice(post.state, state.index, post.state.index);

  const headerRange = rangeFromTokens(tokens, open.range);
  const range = enclosingRange(headerRange, post.redirects);
  const base = {
    range,
    raw:
      range.end.offset === headerRange.end.offset
        ? tokens.map((token) => token.value).join('')
        : textForRange(state.source.tokens, range),
    keywords: { open: open.range, close: close.token?.range ?? null },
    postBodyRedirects: post.redirects,
  };

  return { node: { ...base, ...contents.node }, state: post.state };
}
