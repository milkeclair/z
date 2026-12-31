import type { ListTerminatorNode } from '../../ast';
import { listTerminatorType } from '../boundary/listTerminator';
import { tokenCursor } from '../state/cursor';
import type { NodeResult, ParseState } from '../state/types';

export function readListTerminator(startState: ParseState): NodeResult<ListTerminatorNode | null> {
  const token = tokenCursor(startState).token;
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
      nextState: tokenCursor(startState).advance(),
    };
  }
}
