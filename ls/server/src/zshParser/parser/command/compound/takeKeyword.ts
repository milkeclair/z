import type { Token } from '../../../lexer';
import { bareWordText } from '../../boundary/bareWord';
import { tokenCursor } from '../../state/cursor';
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
  const position = tokenCursor(current);
  const token = position.token;

  if (bareWordText(token) === keyword) {
    return { token, nextState: position.advance() };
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
