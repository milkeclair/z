import type { UnknownNode } from '../../ast';
import type { Token } from '../../lexer';
import { advanceState } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import type { NodeResult, ParseState } from '../state/types';

export function createUnknownCommand(
  state: ParseState,
  token: Token,
  message: string,
  options: {
    readonly consume?: boolean;
  } = {},
): NodeResult<UnknownNode> {
  const diagnosed = addDiagnostic({
    parseState: state,
    kind: 'unknownCommand',
    message,
    tokens: [token],
  });
  const consume = options.consume ?? true;
  const nextState = token.kind === 'eof' || !consume ? diagnosed : advanceState(diagnosed);

  return {
    node: {
      kind: 'unknown',
      range: token.range,
      reason: 'unknownCommand',
    },
    nextState: nextState,
  };
}
