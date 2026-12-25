import type { PipelineTimingNode } from '../../ast';
import { advanceState, currentToken } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { ParseState, ReadTransition } from '../state/types';

const Time = 'time';

type PipelineTimingResult = ReadTransition<{
  readonly timing: PipelineTimingNode | null;
}>;

export function readPipelineTiming(state: ParseState): PipelineTimingResult {
  const current = skipTrivia(state);
  const token = currentToken(current);

  if (token.kind === 'word' && token.quoteKind === 'none' && token.value === Time) {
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
