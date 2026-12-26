import type { UnknownNode } from '../../ast';
import { advanceState, currentToken } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import type { NodeResult, ParseState } from '../state/types';

export function createUnknownCommand(
  commandStart: ParseState,
  {
    message,
    consume = true,
  }: {
    readonly message: string;
    readonly consume?: boolean;
  },
): NodeResult<UnknownNode> {
  const token = currentToken(commandStart);
  const diagnosed = addDiagnostic({
    parseState: commandStart,
    kind: 'unknownCommand',
    message,
    tokens: [token],
  });
  const nextState = token.kind === 'eof' || !consume ? diagnosed : advanceState(diagnosed);

  return {
    node: {
      kind: 'unknown',
      range: token.range,
      reason: 'unknownCommand',
    },
    nextState,
  };
}
