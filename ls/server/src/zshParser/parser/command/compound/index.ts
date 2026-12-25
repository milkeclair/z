import type { CompoundCommandNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { enclosingRange } from '../../../source/enclosingRange';
import { nextLineBoundary } from '../../../source/lineBoundaryIndex';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { textForRange } from '../../../source/textForRange';
import { bareWordText } from '../../boundary/bareWord';
import { readTrailingRedirects } from '../../redirect';
import { advanceState, currentToken, tokenSlice } from '../../state/cursor';
import type { NodeResult, ParseState } from '../../state/types';
import { compoundRules } from './grammar';
import { takeKeyword } from './syntax';
import type { CompoundInput, CompoundRule } from './types';

export function isCompoundStart(token: Token): boolean {
  const keyword = bareWordText(token);

  return keyword !== null && compoundRules.has(keyword);
}

export function parseCompoundCommand(input: CompoundInput): NodeResult<CompoundCommandNode> {
  const { startState } = input;
  const syntax = currentToken(startState).value;
  const rule = compoundRules.get(syntax);

  if (!rule) {
    throw new Error('Expected compound command keyword');
  }

  const shortcut = rule.readShortcut?.(input);

  if (shortcut) {
    return shortcut;
  }

  const result = parseCompoundWithin(input, rule);

  if (result.node.outerSyntax.keywords.close !== null || result.nextState.stopped) {
    return result;
  }

  const boundary = nextLineBoundary(startState.source.tokens, startState.index);

  if (startState.source.tokens[boundary]?.kind === 'eof') {
    return result;
  }

  const at = startState.source.tokens[boundary] ?? startState.source.eof;
  const eof: Token = {
    ...startState.source.eof,
    range: { start: at.range.start, end: at.range.start },
  };
  const window: ParseState = {
    ...startState,
    source: {
      ...startState.source,
      tokens: [...startState.source.tokens.slice(0, boundary), eof],
      eof,
    },
  };
  const recovered = parseCompoundWithin({ ...input, startState: window }, rule);

  return {
    node: recovered.node,
    nextState: { ...recovered.nextState, source: startState.source, index: boundary },
  };
}

function parseCompoundWithin(
  { startState, context, redirectOwner }: CompoundInput,
  rule: CompoundRule,
): NodeResult<CompoundCommandNode> {
  const open = currentToken(startState);
  const contents = rule.read({
    startState: advanceState(startState),
    opening: open,
    readList: context.parseNestedList,
    readWord: context.readWord,
  });
  const close = takeKeyword(contents.nextState, rule.close);
  const post = readTrailingRedirects({
    startState: close.nextState,
    readWord: context.readWord,
    owner: redirectOwner,
  });
  const tokens = tokenSlice(post.nextState, { start: startState.index });

  const headerRange = rangeFromTokens(tokens, open.range);
  const range = enclosingRange(headerRange, post.redirects);
  const base = {
    range,
    outerSyntax: {
      raw:
        range.end.offset === headerRange.end.offset
          ? tokens.map((token) => token.value).join('')
          : textForRange(startState.source.tokens, range),
      keywords: { open: open.range, close: close.token?.range ?? null },
      postBodyRedirects: post.redirects,
    },
  };

  return { node: { ...base, ...contents.node }, nextState: post.nextState };
}
