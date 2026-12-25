import type { CommandNode, CompoundCommandNode, ListNode, WordNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { enclosingRange } from '../../../source/enclosingRange';
import { findLineBoundaryIndex } from '../../../source/lineBoundaryIndex';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { textForRange } from '../../../source/textForRange';
import { bareWordText } from '../../boundary/bareWord';
import type { CommandReaders, ReadWord, RedirectOwner } from '../../readers';
import { readTrailingRedirects } from '../../redirect';
import { advanceState, currentToken, tokenSlice } from '../../state/cursor';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput } from '../../state/types';
import { type CompoundRule, compoundRules } from './grammar';
import { isWordStart, takeKeyword } from './syntax';

export function isCompoundStart(token: Token): boolean {
  const keyword = bareWordText(token);

  return keyword !== null && compoundRules.has(keyword);
}

type CompoundInput = ReadInput<{
  readonly context: CommandReaders;
  readonly redirectOwner: RedirectOwner;
}>;

export function parseCompoundCommand(input: CompoundInput): NodeResult<CompoundCommandNode> {
  const { startState, context } = input;
  const syntax = currentToken(startState).value;
  const rule = compoundRules.get(syntax);

  if (!rule) {
    throw new Error('Expected compound command keyword');
  }

  const count = syntax === 'repeat' ? readShortRepeatCount(startState, context.readWord) : null;

  if (count) {
    return parseShortRepeat(input, count);
  }

  const result = parseCompoundWithin(input, rule);

  if (result.node.outerSyntax.keywords.close !== null || result.nextState.stopped) {
    return result;
  }

  const boundary = findLineBoundaryIndex(startState.source.tokens, startState.index);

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

/** repeatの回数の直後にdoがなければ、単一コマンド形式として読んだ回数を再利用する。 */
function readShortRepeatCount(
  startState: ParseState,
  readWord: ReadWord,
): NodeResult<WordNode> | null {
  const header = skipTrivia(advanceState(startState));

  if (!isWordStart(header)) {
    return null;
  }

  const count = readWord(header);

  return bareWordText(currentToken(skipCommandTerm(count.nextState))) === 'do' ? null : count;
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
            prefix: null,
            first: command,
            rest: [],
          },
        },
      },
    ],
  };
}

function parseShortRepeat(
  { startState, context, redirectOwner }: CompoundInput,
  count: NodeResult<WordNode>,
): NodeResult<CompoundCommandNode> {
  const keyword = currentToken(startState);
  const result = context.parseNestedCommand(skipTrivia(count.nextState), 'enclosing');
  const post = readTrailingRedirects({
    startState: result.nextState,
    readWord: context.readWord,
    owner: redirectOwner,
  });
  const tokens = tokenSlice(post.nextState, { start: startState.index });

  const headerRange = rangeFromTokens(tokens, keyword.range);
  const range = enclosingRange(headerRange, [result.node, ...post.redirects]);

  return {
    node: {
      kind: 'repeatCommand',
      range,
      outerSyntax: {
        raw:
          range.end.offset === headerRange.end.offset
            ? tokens.map((token) => token.value).join('')
            : textForRange(startState.source.tokens, range),
        keywords: { open: keyword.range, close: null },
        postBodyRedirects: post.redirects,
      },
      count: count.node,
      body: listFromCommand(result.node),
    },
    nextState: post.nextState,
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
