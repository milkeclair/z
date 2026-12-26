import type { Token } from '../../../lexer';
import { bareWordText } from '../../boundary/bareWord';
import { advanceState, currentToken } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipTrivia } from '../../state/trivia';
import type { ParseState, ReadTransition } from '../../state/types';

export function takeKeyword(
  startState: ParseState,
  keyword: string,
): ReadTransition<{
  readonly token: Token | null;
}> {
  const current = skipTrivia(startState);
  const token = currentToken(current);

  if (bareWordText(token) === keyword) {
    return { token, nextState: advanceState(current) };
  }

  return {
    token: null,
    nextState: addDiagnostic({
      parseState: current,
      kind: 'missingCompoundEnd',
      message: `Expected ${keyword}`,
      tokens: [token],
    }),
  };
}
