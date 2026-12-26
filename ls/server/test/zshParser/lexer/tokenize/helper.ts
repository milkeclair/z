import { Lexer } from '../../../../src/zshParser/lexer';

export function tokenize(
  input: string,
  options: Parameters<typeof Lexer.tokenize>[1] = { sourceFile: 'test.zsh' },
) {
  return Lexer.tokenize(input, options);
}
