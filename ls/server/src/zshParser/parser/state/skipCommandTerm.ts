import { again, done, loop } from '../../../util/loop';
import { isOperator } from '../../token';
import { tokenCursor } from './cursor';
import { skipTrivia } from './trivia';
import type { ParseState } from './types';

export function skipCommandTerm(parseState: ParseState): ParseState {
  return loop(skipTrivia(parseState), (current) => {
    const position = tokenCursor(current);
    const token = position.token;

    return token.kind === 'newline' || isOperator(token, 'semicolon')
      ? again(skipTrivia(position.advance()))
      : done(current);
  });
}
