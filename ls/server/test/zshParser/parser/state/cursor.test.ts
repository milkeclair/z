import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { createParseState } from '../../../../src/zshParser/parser/state/create';
import { advanceState, tokenSlice } from '../../../../src/zshParser/parser/state/cursor';

describe('tokenSlice', () => {
  describe('構文の字句範囲を取り出す場合', () => {
    test('終端を省略した場合は現在の字句位置を含めない', () => {
      const initial = createParseState(Lexer.tokenize('echo hi\n').tokens);
      const cursor = advanceState(initial, 2);

      expect(tokenSlice(cursor, { start: 0 })).toEqual(initial.source.tokens.slice(0, 2));
    });

    test('構文上の終端が現在位置より手前なら明示した範囲を返す', () => {
      const initial = createParseState(Lexer.tokenize('echo hi\n').tokens);
      const cursor = advanceState(initial, 3);

      expect(tokenSlice(cursor, { start: 0, endExclusive: 1 })).toEqual(
        initial.source.tokens.slice(0, 1),
      );
    });
  });
});
