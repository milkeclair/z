import { Lexer } from '../../../../src/zshParser/lexer';
import type { TokenizeOptions } from '../../../../src/zshParser/token';

export function tokenize(input: string, options: TokenizeOptions = { sourceFile: 'test.zsh' }) {
  return Lexer.tokenize(input, options);
}
