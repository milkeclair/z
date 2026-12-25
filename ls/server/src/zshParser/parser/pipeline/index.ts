import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { PipelineNode } from '../../ast';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import type { ReadCommand } from '../readers';
import type { NodeResult, ParseState, ReadTransition } from '../state';
import {
  advanceState,
  currentToken,
  skipLineContinuingTrivia,
  skipTrivia,
  tokenSlice,
} from '../state';
import { readPipelineModifier } from './modifier';
import { createPipelineOperatorNode, pipelineOperatorType } from './operator';
import { readPipelineTiming } from './timing';

type PipelineRestResult = ReadTransition<{
  readonly rest: PipelineNode['rest'];
}>;

export function parsePipeline({
  state,
  readCommand,
}: {
  readonly state: ParseState;
  readonly readCommand: ReadCommand;
}): NodeResult<PipelineNode> {
  const startState = skipTrivia(state);
  const startIndex = startState.index;
  const timing = readPipelineTiming(startState);
  const modifier = readPipelineModifier(timing.nextState);
  const command = readCommand(modifier.nextState);

  const rest = readPipelineRest({
    state: command.nextState,
    readCommand,
  });
  const tokens = tokenSlice(rest.nextState, { start: startIndex });

  return {
    node: {
      kind: 'pipeline',
      range: enclosingRange(rangeFromTokens(tokens, command.node.range), [
        command.node,
        ...rest.rest.map((item) => item.command),
      ]),
      timing: timing.timing,
      modifier: modifier.modifier,
      first: command.node,
      rest: rest.rest,
    },
    nextState: rest.nextState,
  };
}

function readPipelineRest({
  state,
  readCommand,
}: {
  readonly state: ParseState;
  readonly readCommand: ReadCommand;
}): PipelineRestResult {
  type Progress = {
    readonly current: ParseState;
    readonly collected: Stack<PipelineNode['rest'][number]> | null;
  };

  const initial: Progress = { current: skipTrivia(state), collected: null };

  return loop<Progress, PipelineRestResult>(initial, ({ current, collected }) => {
    const token = currentToken(current);
    const type = pipelineOperatorType(token);

    if (current.stopped || !type) {
      return done({ rest: Array.from(stackValues(collected)).toReversed(), nextState: current });
    }

    const parsed = readCommand(skipLineContinuingTrivia(advanceState(current)));

    return again({
      current: skipTrivia(parsed.nextState),
      collected: pushStack(
        {
          operator: createPipelineOperatorNode(token, type),
          command: parsed.node,
        },
        collected,
      ),
    });
  });
}
