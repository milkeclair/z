import { again, done, loop } from '../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../util/stack';
import type { PipelineNode } from '../../ast';
import { enclosingRange } from '../../source/enclosingRange';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { parseCommand } from '../command';
import type { ParserContext } from '../context';
import type { NodeResult, ParseState } from '../state';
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

type PipelineRestResult = {
  readonly rest: PipelineNode['rest'];
  readonly state: ParseState;
};

export function parsePipeline({
  state,
  context,
}: {
  readonly state: ParseState;
  readonly context: ParserContext;
}): NodeResult<PipelineNode> {
  const startState = skipTrivia(state);
  const startIndex = startState.index;
  const timing = readPipelineTiming(startState);
  const modifier = readPipelineModifier(timing.state);
  const command = parseCommand({
    state: modifier.state,
    context,
  });

  const rest = readPipelineRest({
    state: command.state,
    context,
  });
  const tokens = tokenSlice(rest.state, startIndex, rest.state.index);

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
    state: rest.state,
  };
}

function readPipelineRest({
  state,
  context,
}: {
  readonly state: ParseState;
  readonly context: ParserContext;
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
      return done({ rest: Array.from(stackValues(collected)).toReversed(), state: current });
    }

    const parsed = parseCommand({
      state: skipLineContinuingTrivia(advanceState(current)),
      context,
    });

    return again({
      current: skipTrivia(parsed.state),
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
