import type { Token } from '../../../lexer';
import { bareWordText } from '../../boundary/bareWord';
import { isProcessSubstitutionStart } from '../../boundary/processSubstitutionStart';
import { advanceState, currentToken } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipTrivia } from '../../state/trivia';
import type { ParseState, ReadTransition } from '../../state/types';

export function isWordStart(startState: ParseState): boolean {
  return (
    currentToken(startState).kind === 'word' ||
    isProcessSubstitutionStart(startState.source.tokens, startState.index)
  );
}

export function endAt(...words: readonly string[]) {
  return (token: Token): boolean => {
    const keyword = bareWordText(token);

    return token.kind === 'eof' || (keyword !== null && words.includes(keyword));
  };
}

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
