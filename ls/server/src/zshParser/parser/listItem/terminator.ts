import type { ListTerminatorNode, ListTerminatorType } from '../../ast';
import { listTerminatorType } from '../boundary';
import type { NodeResult, ParseState } from '../state';
import { advanceState, currentToken } from '../state';

export function readListTerminator(state: ParseState): NodeResult<ListTerminatorNode | null> {
  const token = currentToken(state);
  const type = listTerminatorType(token);

  if (!type) {
    return {
      node: null,
      nextState: state,
    };
  } else {
    return createListTerminatorNode(state, type);
  }
}

function createListTerminatorNode(
  state: ParseState,
  type: ListTerminatorType,
): NodeResult<ListTerminatorNode> {
  const token = currentToken(state);

  return {
    node: {
      kind: 'terminator',
      range: token.range,
      type,
    },
    nextState: advanceState(state),
  };
}
