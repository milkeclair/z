import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { SublistContinuation, SublistNode } from '../../ast';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import type { ReadCommand } from '../readers';
import { parsePipeline } from '../pipeline';
import type { NodeResult, ParseState } from '../state';
import {
  advanceState,
  currentToken,
  skipLineContinuingTrivia,
  skipTrivia,
  tokenSlice,
} from '../state';
import { createLogicalOperatorNode, logicalOperatorType } from './operator';

type SublistRestResult = {
  readonly rest: readonly SublistContinuation[];
  readonly state: ParseState;
};

export function parseSublist({
  state,
  readCommand,
}: {
  readonly state: ParseState;
  readonly readCommand: ReadCommand;
}): NodeResult<SublistNode> {
  const startState = skipTrivia(state);
  const startIndex = startState.index;
  const first = parsePipeline({
    state: startState,
    readCommand,
  });
  const rest = readSublistRest({
    state: first.state,
    readCommand,
  });
  const tokens = tokenSlice(rest.state, startIndex, rest.state.index);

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
    state: rest.state,
  };
}

function readSublistRest({
  state,
  readCommand,
}: {
  readonly state: ParseState;
  readonly readCommand: ReadCommand;
}): SublistRestResult {
  type Progress = {
    readonly current: ParseState;
    readonly collected: Stack<SublistContinuation> | null;
  };

  const initial: Progress = { current: skipTrivia(state), collected: null };

  return loop<Progress, SublistRestResult>(initial, ({ current, collected }) => {
    const token = currentToken(current);
    const type = logicalOperatorType(token);

    if (current.stopped || !type) {
      return done({ rest: Array.from(stackValues(collected)).toReversed(), state: current });
    }

    const parsed = parsePipeline({
      state: skipLineContinuingTrivia(advanceState(current)),
      readCommand,
    });

    return again({
      current: skipTrivia(parsed.state),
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
