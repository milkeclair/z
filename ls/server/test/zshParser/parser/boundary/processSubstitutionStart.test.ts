import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { startsProcessSubstitution } from '../../../../src/zshParser/parser/boundary/processSubstitutionStart';

describe('startsProcessSubstitution', () => {
  describe('括弧と演算子の境界を読む場合', () => {
    test('隣接するプロセス置換の開始を認識する', () => {
      const { tokens } = Lexer.tokenize('<(print value)');

      expect(startsProcessSubstitution(tokens, 0)).toBe(true);
    });

    test('空白で離れていれば置換として扱わない', () => {
      const { tokens } = Lexer.tokenize('< (print value)');

      expect(startsProcessSubstitution(tokens, 0)).toBe(false);
    });
  });
});
