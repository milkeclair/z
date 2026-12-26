import type { ListTerminatorType } from '../../ast';
import type { Token } from '../../lexer';

export function listTerminatorType(token: Token): ListTerminatorType | null {
  if (token.kind === 'newline') {
    return 'newline';
  }

  if (token.kind !== 'operator') {
    return null;
  }

  switch (token.operatorKind) {
    case 'semicolon':
    case 'background':
    case 'backgroundPipe':
    case 'backgroundBang':
      return token.operatorKind;
    default:
      return null;
  }
}
