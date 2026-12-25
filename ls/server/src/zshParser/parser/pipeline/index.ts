import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { PipelineNode } from '../../ast';
import { laterPosition } from '../../source/laterPosition';
import type { SourcePosition } from '../../source/location';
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
  readonly end: SourcePosition;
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
    firstEnd: command.node.range.end,
    readCommand,
  });
  const tokens = tokenSlice(rest.nextState, { start: startIndex });
  const range = rangeFromTokens(tokens, command.node.range);

  return {
    node: {
      kind: 'pipeline',
      range: { start: range.start, end: laterPosition(range.end, rest.end) },
      prefix:
        timing.timing || modifier.modifier
          ? { timing: timing.timing, modifier: modifier.modifier }
          : null,
      first: command.node,
      rest: rest.rest,
    },
    nextState: rest.nextState,
  };
}

function readPipelineRest({
  startState,
  firstEnd,
  readCommand,
}: ReadInput<{
  readonly firstEnd: SourcePosition;
  readonly readCommand: ReadCommand;
}>): PipelineRestResult {
  type Progress = {
    readonly current: ParseState;
    readonly collected: Stack<PipelineNode['rest'][number]> | null;
    readonly end: SourcePosition;
  };

  const initial: Progress = { current: skipTrivia(startState), collected: null, end: firstEnd };

  return loop<Progress, PipelineRestResult>(initial, ({ current, collected, end }) => {
    const token = currentToken(current);
    const type = pipelineOperatorType(token);

    if (current.stopped || !type) {
      return done({
        rest: Array.from(stackValues(collected)).toReversed(),
        nextState: current,
        end,
      });
    }

    const parsed = readCommand(skipTrivia(advanceState(current), 'continuing'));

    return again({
      current: skipTrivia(parsed.nextState),
      end: laterPosition(end, parsed.node.range.end),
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
