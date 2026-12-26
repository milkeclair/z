import { again, done, loop } from '../../../util/loop';
import { isOperator } from '../../token';
import { advanceState, currentToken } from './cursor';
import { skipTrivia } from './trivia';
import type { ParseState } from './types';

export function skipCommandTerm(parseState: ParseState): ParseState {
  return loop(skipTrivia(parseState), (current) => {
    const token = currentToken(current);

    return token.kind === 'newline' || isOperator(token, 'semicolon')
      ? again(skipTrivia(advanceState(current)))
      : done(current);
  });
}
