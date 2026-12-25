import type { Token } from '../../../lexer';
import type { ParseState, ReadTransition } from '../../state';
import { addDiagnostic, advanceState, currentToken, skipTrivia } from '../../state';
import { isProcessSubstitutionStart } from '../../word';

export function isWordStart(state: ParseState): boolean {
  return (
    currentToken(state).kind === 'word' ||
    isProcessSubstitutionStart(state.source.tokens, state.index)
  );
}

export function isWord(token: Token, value: string): boolean {
  return token.kind === 'word' && token.quoteKind === 'none' && token.value === value;
}

export function endAt(...words: readonly string[]) {
  return (token: Token): boolean =>
    token.kind === 'eof' || words.some((word) => isWord(token, word));
}

export { skipCommandTerm } from '../term';

export function takeKeyword(
  state: ParseState,
  value: string,
): ReadTransition<{
  readonly token: Token | null;
}> {
  const current = skipTrivia(state);
  const token = currentToken(current);

  if (isWord(token, value)) {
    return { token, nextState: advanceState(current) };
  }

  return {
    token: null,
    nextState: addDiagnostic({
      state: current,
      kind: 'missingCompoundEnd',
      message: `Expected ${value}`,
      tokens: [token],
    }),
  };
}
