import type { PipelineTimingNode } from '../../ast';
import { bareWordText } from '../boundary/bareWord';
import { tokenCursor } from '../state/cursor';
import { skipTrivia } from '../state/trivia';
import type { ParseState, ReadTransition } from '../state/types';

const Time = 'time';

type PipelineTimingResult = ReadTransition<{
  readonly timing: PipelineTimingNode | null;
}>;

export function readPipelineTiming(startState: ParseState): PipelineTimingResult {
  const current = skipTrivia(startState);
  const position = tokenCursor(current);
  const token = position.token;

  if (bareWordText(token) === Time) {
    return {
      timing: {
        kind: 'pipelineTiming',
        range: token.range,
      },
      nextState: position.advance(),
    };
  } else {
    return {
      timing: null,
      nextState: current,
    };
  }
}
