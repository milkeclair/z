import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { SublistContinuation, SublistNode } from '../../ast';
import { laterPosition } from '../../source/laterPosition';
import type { SourcePosition } from '../../source/location';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { parsePipeline } from '../pipeline';
import type { ReadCommand } from '../readers';
import { advanceState, currentToken, tokenSlice } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../state/types';
import { createLogicalOperatorNode, logicalOperatorType } from './operator';

type SublistRestResult = ReadTransition<{
  readonly rest: readonly SublistContinuation[];
  readonly end: SourcePosition;
}>;

export function parseSublist({
  startState,
  readCommand,
}: ReadInput<{
  readonly readCommand: ReadCommand;
}>): NodeResult<SublistNode> {
  const sublistStart = skipTrivia(startState);
  const startIndex = sublistStart.index;
  const first = parsePipeline({
    startState: sublistStart,
    readCommand,
  });

  const rest = readSublistRest({
    startState: first.nextState,
    firstEnd: first.node.range.end,
    readCommand,
  });
  const tokens = tokenSlice(rest.nextState, { start: startIndex });
  const range = rangeFromTokens(tokens, first.node.range);

  return {
    node: {
      kind: 'sublist',
      range: { start: range.start, end: laterPosition(range.end, rest.end) },
      first: first.node,
      rest: rest.rest,
    },
    nextState: rest.nextState,
  };
}

function readSublistRest({
  startState,
  firstEnd,
  readCommand,
}: ReadInput<{
  readonly firstEnd: SourcePosition;
  readonly readCommand: ReadCommand;
}>): SublistRestResult {
  type Progress = {
    readonly current: ParseState;
    readonly collected: Stack<SublistContinuation> | null;
    readonly end: SourcePosition;
  };

  const initial: Progress = { current: skipTrivia(startState), collected: null, end: firstEnd };

  return loop<Progress, SublistRestResult>(initial, ({ current, collected, end }) => {
    const token = currentToken(current);
    const type = logicalOperatorType(token);

    if (current.stopped || !type) {
      return done({
        rest: Array.from(stackValues(collected)).toReversed(),
        nextState: current,
        end,
      });
    }

    const parsed = parsePipeline({
      startState: skipTrivia(advanceState(current), 'continuing'),
      readCommand,
    });

    return again({
      current: skipTrivia(parsed.nextState),
      end: laterPosition(end, parsed.node.range.end),
      collected: pushStack(
        {
          operator: createLogicalOperatorNode(token, type),
          pipeline: parsed.node,
        },
        collected,
      ),
    });
  });
}
