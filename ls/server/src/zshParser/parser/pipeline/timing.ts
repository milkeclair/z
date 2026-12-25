import type { PipelineTimingNode } from '../../ast';
import { bareWordText } from '../boundary/bareWord';
import { advanceState, currentToken } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { ParseState, ReadTransition } from '../state/types';

const Time = 'time';

type PipelineTimingResult = ReadTransition<{
  readonly timing: PipelineTimingNode | null;
}>;

export function readPipelineTiming(startState: ParseState): PipelineTimingResult {
  const current = skipTrivia(startState);
  const token = currentToken(current);

  if (bareWordText(token) === Time) {
    return {
      timing: {
        kind: 'pipelineTiming',
        range: token.range,
      },
      nextState: advanceState(current),
    };
  } else {
    return {
      timing: null,
      nextState: current,
    };
  }
}
