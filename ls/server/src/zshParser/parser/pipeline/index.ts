import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { PipelineNode } from '../../ast';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import type { ReadCommand } from '../readers';
import { advanceState, currentToken, tokenSlice } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../state/types';
import { readPipelineModifier } from './modifier';
import { createPipelineOperatorNode, pipelineOperatorType } from './operator';
import { readPipelineTiming } from './timing';

type PipelineRestResult = ReadTransition<{
  readonly rest: PipelineNode['rest'];
}>;

export function parsePipeline({
  startState,
  readCommand,
}: ReadInput<{
  readonly readCommand: ReadCommand;
}>): NodeResult<PipelineNode> {
  const pipelineStart = skipTrivia(startState);
  const startIndex = pipelineStart.index;
  const timing = readPipelineTiming(pipelineStart);
  const modifier = readPipelineModifier(timing.nextState);
  const command = readCommand(modifier.nextState);

  const rest = readPipelineRest({
    startState: command.nextState,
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
  startState,
  readCommand,
}: ReadInput<{
  readonly readCommand: ReadCommand;
}>): PipelineRestResult {
  type Progress = {
    readonly current: ParseState;
    readonly collected: Stack<PipelineNode['rest'][number]> | null;
  };

  const initial: Progress = { current: skipTrivia(startState), collected: null };

  return loop<Progress, PipelineRestResult>(initial, ({ current, collected }) => {
    const token = currentToken(current);
    const type = pipelineOperatorType(token);

    if (current.stopped || !type) {
      return done({ rest: Array.from(stackValues(collected)).toReversed(), nextState: current });
    }

    const parsed = readCommand(skipTrivia(advanceState(current), 'continuing'));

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
