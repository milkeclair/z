import type { CompoundCommandNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { enclosingSource } from '../../../source/enclosingSource';
import { nextLineBoundary } from '../../../source/lineBoundaryIndex';
import { bareWordText } from '../../boundary/bareWord';
import { readTrailingRedirects } from '../../redirect/trailing';
import { tokenCursor } from '../../state/cursor';
import type { NodeResult, ParseState } from '../../state/types';
import { compoundRules } from './grammar';
import { takeKeyword } from './takeKeyword';
import type { CompoundInput, CompoundRule } from './types';

/** 開始語を認識できる場合だけ複合コマンドとして解析する。 */
export function parseCompoundCommand(input: CompoundInput): NodeResult<CompoundCommandNode> | null {
  const { startState } = input;
  const keyword = bareWordText(tokenCursor(startState).token);
  const rule = keyword === null ? undefined : compoundRules.get(keyword);

  if (!rule) {
    return null;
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
  const open = tokenCursor(startState).token;
  const contents = rule.read({
    startState: tokenCursor(startState).advance(),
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
  const tokens = tokenCursor(post.nextState).consumed({ start: startState.index });

  const { range, raw } = enclosingSource({
    tokens: startState.source.tokens,
    consumed: tokens,
    fallback: open.range,
    children: post.redirects,
  });
  const base = {
    range,
    outerSyntax: {
      raw,
      keywords: { open: open.range, close: close.token?.range ?? null },
      postBodyRedirects: post.redirects,
    },
  };

  return { node: { ...base, ...contents.node }, nextState: post.nextState };
}
