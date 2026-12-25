import { Lexer } from '../../src/zshParser/lexer';
import { Parser } from '../../src/zshParser/parser';

/** テスト対象の原文を実際のLexerとParserで解析し、指定時は同じ文書名を双方で使う。 */
export function parseSource(input: string, sourceFile?: string) {
  const { tokens } = Lexer.tokenize(input, { sourceFile });

  return Parser.parse(tokens, { sourceFile, path: sourceFile });
}
