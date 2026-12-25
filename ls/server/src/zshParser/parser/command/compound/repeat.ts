import type { CommandNode, CompoundCommandNode, ListNode, WordNode } from '../../../ast';
import { enclosingRange } from '../../../source/enclosingRange';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import { textForRange } from '../../../source/textForRange';
import { bareWordText } from '../../boundary/bareWord';
import type { ReadWord } from '../../readers';
import { readTrailingRedirects } from '../../redirect';
import { advanceState, currentToken, tokenSlice } from '../../state/cursor';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput } from '../../state/types';
import { readRequiredWord } from './requiredWord';
import { endAt, isWordStart, takeKeyword } from './syntax';
import type { CompoundContents, CompoundInput, CompoundReaders, CompoundRule } from './types';

function readRepeatBody({
  startState,
  readList,
  readWord,
}: ReadInput<CompoundReaders>): NodeResult<CompoundContents> {
  const count = readRequiredWord({
    startState: skipTrivia(startState),
    readWord,
    message: 'Expected repeat count',
  });
  const ready = takeKeyword(skipCommandTerm(count.nextState), 'do').nextState;
  const body = readList(ready, endAt('done'));

  return {
    node: { kind: 'repeatCommand', count: count.node, body: body.node },
    nextState: body.nextState,
  };
}

/** repeatの回数の直後にdoがなければ、単一コマンド形式として読んだ回数を再利用する。 */
function readShortCount(startState: ParseState, readWord: ReadWord): NodeResult<WordNode> | null {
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

function parseShortForm(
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

/** 回数の後にはdo形式または単一コマンド形式が続く。 */
export const repeatRule: CompoundRule = {
  close: 'done',
  read: readRepeatBody,
  readShortcut(input) {
    const count = readShortCount(input.startState, input.context.readWord);

    return count ? parseShortForm(input, count) : null;
  },
};
