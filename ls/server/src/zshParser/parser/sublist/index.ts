import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { SublistContinuation, SublistNode } from '../../ast';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { parsePipeline } from '../pipeline';
import type { ReadCommand } from '../readers';
import { advanceState, currentToken, tokenSlice } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../state/types';
import { createLogicalOperatorNode, logicalOperatorType } from './operator';

type SublistRestResult = ReadTransition<{
  readonly rest: readonly SublistContinuation[];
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
    readCommand,
  });
  const tokens = tokenSlice(rest.nextState, { start: startIndex });

  return {
    node: {
      kind: 'sublist',
      range: enclosingRange(rangeFromTokens(tokens, first.node.range), [
        first.node,
        ...rest.rest.map((item) => item.pipeline),
      ]),
      first: first.node,
      rest: rest.rest,
    },
    nextState: rest.nextState,
  };
}

function readSublistRest({
  startState,
  readCommand,
}: ReadInput<{
  readonly readCommand: ReadCommand;
}>): SublistRestResult {
  type Progress = {
    readonly current: ParseState;
    readonly collected: Stack<SublistContinuation> | null;
  };

  const initial: Progress = { current: skipTrivia(startState), collected: null };

  return loop<Progress, SublistRestResult>(initial, ({ current, collected }) => {
    const token = currentToken(current);
    const type = logicalOperatorType(token);

    if (current.stopped || !type) {
      return done({ rest: Array.from(stackValues(collected)).toReversed(), nextState: current });
    }

    const parsed = parsePipeline({
      startState: skipTrivia(advanceState(current), 'continuing'),
      readCommand,
    });

    return again({
      current: skipTrivia(parsed.nextState),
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
