import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackInsertionOrder } from '../../../../util/stack';
import type { IfBranchNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { bareWordText } from '../../boundary/bareWord';
import { endAtKeyword } from '../../boundary/keywordEnd';
import type { ParseList } from '../../list/types';
import { tokenCursor } from '../../state/cursor';
import type { NodeResult, ParseState, ReadInput } from '../../state/types';
import { takeKeyword } from './takeKeyword';
import type { CompoundContents, CompoundRule } from './types';

function readIfBody({
  startState,
  readList,
  opening,
}: ReadInput<{
  readonly readList: ParseList;
  readonly opening: Token;
}>): NodeResult<CompoundContents> {
  const initial: {
    readonly current: ParseState;
    readonly keyword: Token;
    readonly branches: Stack<IfBranchNode> | null;
  } = { current: startState, keyword: opening, branches: null };
  const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
    const condition = readList(progress.current, endAtKeyword('then', 'fi'));
    const then = takeKeyword(condition.nextState, 'then');
    const body = readList(then.nextState, endAtKeyword('elif', 'else', 'fi'));
    const branches = pushStack<IfBranchNode>(
      {
        kind: 'ifBranch',
        range: { start: progress.keyword.range.start, end: body.node.range.end },
        keywords: { open: progress.keyword.range, close: then.token?.range ?? null },
        condition: condition.node,
        body: body.node,
      },
      progress.branches,
    );
    const keyword = tokenCursor(body.nextState).token;

    return bareWordText(keyword) === 'elif'
      ? again({ current: tokenCursor(body.nextState).advance(), keyword, branches })
      : done({ current: body.nextState, keyword: progress.keyword, branches });
  });
  const alternative =
    bareWordText(tokenCursor(parsed.current).token) === 'else'
      ? readList(tokenCursor(parsed.current).advance(), endAtKeyword('fi'))
      : null;

  return {
    node: {
      kind: 'ifCommand',
      branches: stackInsertionOrder(parsed.branches),
      elseBody: alternative?.node ?? null,
    },
    nextState: alternative?.nextState ?? parsed.current,
  };
}

function readConditionalLoop({
  startState,
  readList,
  kind,
}: ReadInput<{
  readonly readList: ParseList;
  readonly kind: 'whileCommand' | 'untilCommand';
}>): NodeResult<CompoundContents> {
  const condition = readList(startState, endAtKeyword('do', 'done'));
  const keyword = takeKeyword(condition.nextState, 'do');
  const body = readList(keyword.nextState, endAtKeyword('done'));

  return { node: { kind, condition: condition.node, body: body.node }, nextState: body.nextState };
}

function loopRule(kind: 'whileCommand' | 'untilCommand') {
  return {
    close: 'done',
    read: (input: ReadInput<{ readonly readList: ParseList }>) =>
      readConditionalLoop({ ...input, kind }),
  } satisfies CompoundRule;
}

export const conditionalRules = {
  if: { close: 'fi', read: readIfBody },
  while: loopRule('whileCommand'),
  until: loopRule('untilCommand'),
} satisfies Record<string, CompoundRule>;
