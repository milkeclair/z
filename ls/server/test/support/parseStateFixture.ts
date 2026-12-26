import { Lexer } from '../../src/zshParser/lexer';
import { createParseState } from '../../src/zshParser/parser/state/create';

/** 構文の部分読取を検証するため、原文から初期の解析位置と字句索引を準備する。 */
export function parseStateFixture(source: string, sourceFile?: string) {
  return createParseState(Lexer.tokenize(source, { sourceFile }).tokens);
}
