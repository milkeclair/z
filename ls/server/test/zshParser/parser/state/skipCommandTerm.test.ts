import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { createParseState } from '../../../../src/zshParser/parser/state/create';
import { currentToken } from '../../../../src/zshParser/parser/state/cursor';
import { skipCommandTerm } from '../../../../src/zshParser/parser/state/skipCommandTerm';

describe('skipCommandTerm', () => {
  describe('コマンドの区切りから次の構文へ移動する場合', () => {
    test('コメントと改行とセミコロンを越えて次の単語を読む', () => {
      const initial = createParseState(Lexer.tokenize(' # comment\n;\n print value').tokens);
      const next = skipCommandTerm(initial);

      expect(currentToken(next)).toMatchObject({ kind: 'word', value: 'print' });
      expect(next.source).toBe(initial.source);
      expect(next.observations).toBe(initial.observations);
    });

    test('バックグラウンド実行の演算子は消費しない', () => {
      const initial = createParseState(Lexer.tokenize('& print value').tokens);

      expect(skipCommandTerm(initial)).toBe(initial);
    });
  });
});
