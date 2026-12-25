import type { ListTerminatorType } from '../../ast';
import type { Token } from '../../lexer';
import { isOperator } from '../../lexer/token';

export function listTerminatorType(token: Token): ListTerminatorType | null {
  if (token.kind === 'newline') {
    return 'newline';
  } else if (isOperator(token, 'semicolon')) {
    return 'semicolon';
  } else if (isOperator(token, 'background')) {
    return 'background';
  } else if (isOperator(token, 'backgroundPipe')) {
    return 'backgroundPipe';
  } else if (isOperator(token, 'backgroundBang')) {
    return 'backgroundBang';
  } else {
    return null;
  }
}
