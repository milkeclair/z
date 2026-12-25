import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../../util/stack';
import type { IfBranchNode } from '../../../ast';
import type { Token } from '../../../lexer';
import type { ParseList } from '../../list/types';
import type { NodeResult, ParseState } from '../../state';
import { advanceState, currentToken } from '../../state';
import { endAt, isWord, takeKeyword } from './syntax';
import type { CompoundContents } from './types';

export function readIfBody({
  startState,
  readList,
  opening,
}: {
  readonly startState: ParseState;
  readonly readList: ParseList;
  readonly opening: Token;
}): NodeResult<CompoundContents> {
  const initial: {
    readonly current: ParseState;
    readonly keyword: Token;
    readonly branches: Stack<IfBranchNode> | null;
  } = { current: startState, keyword: opening, branches: null };
  const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
    const condition = readList(progress.current, endAt('then', 'fi'));
    const then = takeKeyword(condition.nextState, 'then');
    const body = readList(then.nextState, endAt('elif', 'else', 'fi'));
    const branches = pushStack<IfBranchNode>(
      {
        kind: 'ifBranch',
        range: { start: progress.keyword.range.start, end: body.node.range.end },
        keyword: progress.keyword.range,
        condition: condition.node,
        thenKeyword: then.token?.range ?? null,
        body: body.node,
      },
      progress.branches,
    );
    const keyword = currentToken(body.nextState);

    return isWord(keyword, 'elif')
      ? again({ current: advanceState(body.nextState), keyword, branches })
      : done({ current: body.nextState, keyword: progress.keyword, branches });
  });
  const alternative = isWord(currentToken(parsed.current), 'else')
    ? readList(advanceState(parsed.current), endAt('fi'))
    : null;

  return {
    node: {
      kind: 'ifCommand',
      branches: Array.from(stackValues(parsed.branches)).toReversed(),
      elseBody: alternative?.node ?? null,
    },
    nextState: alternative?.nextState ?? parsed.current,
  };
}

export function readConditionalLoopBody({
  startState,
  readList,
  kind,
}: {
  readonly startState: ParseState;
  readonly readList: ParseList;
  readonly kind: 'whileCommand' | 'untilCommand';
}): NodeResult<CompoundContents> {
  const condition = readList(startState, endAt('do', 'done'));
  const keyword = takeKeyword(condition.nextState, 'do');
  const body = readList(keyword.nextState, endAt('done'));

  return { node: { kind, condition: condition.node, body: body.node }, nextState: body.nextState };
}
