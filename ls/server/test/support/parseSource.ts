import { Lexer } from '../../src/zshParser/lexer';
import { Parser } from '../../src/zshParser/parser';

/** テスト対象の原文を実際のLexerとParserで解析し、両段階の診断を保持して指定時は同じ文書名を双方で使う。 */
export function parseSource(input: string, sourceFile?: string) {
  const lexed = Lexer.tokenize(input, { sourceFile });
  const parsed = Parser.parse(lexed.tokens, { sourceFile, path: sourceFile });

  return { ...parsed, lexerDiagnostics: lexed.diagnostics };
}
