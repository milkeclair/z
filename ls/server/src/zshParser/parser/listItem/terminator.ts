import type { ListTerminatorNode } from '../../ast';
import { listTerminatorType } from '../boundary/listTerminator';
import { advanceState, currentToken } from '../state/cursor';
import type { NodeResult, ParseState } from '../state/types';

export function readListTerminator(startState: ParseState): NodeResult<ListTerminatorNode | null> {
  const token = currentToken(startState);
  const terminatorType = listTerminatorType(token);

  if (!terminatorType) {
    return {
      node: null,
      nextState: startState,
    };
  } else {
    return {
      node: {
        kind: 'terminator',
        range: token.range,
        type: terminatorType,
      },
      nextState: advanceState(startState),
    };
  }
}
