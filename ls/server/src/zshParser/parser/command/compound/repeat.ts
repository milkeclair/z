import type { CommandNode, CompoundCommandNode, ListNode, WordNode } from '../../../ast';
import { enclosingSource } from '../../../source/enclosingSource';
import { bareWordText } from '../../boundary/bareWord';
import { endAtKeyword } from '../../boundary/keywordEnd';
import { startsWord } from '../../boundary/wordStart';
import type { ReadWord } from '../../readers';
import { readTrailingRedirects } from '../../redirect/trailing';
import { tokenCursor } from '../../state/cursor';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput } from '../../state/types';
import { readRequiredWord } from './requiredWord';
import { takeKeyword } from './takeKeyword';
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
  const body = readList(ready, endAtKeyword('done'));

  return {
    node: { kind: 'repeatCommand', count: count.node, body: body.node },
    nextState: body.nextState,
  };
}

/** repeatの回数の直後にdoがなければ、単一コマンド形式として読んだ回数を再利用する。 */
function readShortCount(startState: ParseState, readWord: ReadWord): NodeResult<WordNode> | null {
  const header = skipTrivia(tokenCursor(startState).advance());

  if (!startsWord(header.source.tokens, header.index)) {
    return null;
  }

  const count = readWord(header);

  return bareWordText(tokenCursor(skipCommandTerm(count.nextState)).token) === 'do' ? null : count;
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
  const keyword = tokenCursor(startState).token;
  const result = context.parseNestedCommand(skipTrivia(count.nextState), 'enclosing');
  const post = readTrailingRedirects({
    startState: result.nextState,
    readWord: context.readWord,
    owner: redirectOwner,
  });
  const tokens = tokenCursor(post.nextState).consumed({ start: startState.index });

  const { range, raw } = enclosingSource({
    tokens: startState.source.tokens,
    consumed: tokens,
    fallback: keyword.range,
    children: [result.node, ...post.redirects],
  });

  return {
    node: {
      kind: 'repeatCommand',
      range,
      outerSyntax: {
        raw,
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
