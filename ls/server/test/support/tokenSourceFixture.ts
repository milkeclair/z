import { Lexer } from '../../src/zshParser/lexer';

/** 原文と隙間のないLexer座標から索引を準備し、Parser側の索引処理に依存しない。 */
export function tokenSourceFixture(text: string) {
  const { tokens } = Lexer.tokenize(text);

  return { tokens, tokenText: { text, ends: tokens.map((token) => token.range.end.offset) } };
}
