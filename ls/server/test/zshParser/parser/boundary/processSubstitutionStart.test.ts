import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { isProcessSubstitutionStart } from '../../../../src/zshParser/parser/boundary/processSubstitutionStart';

describe('isProcessSubstitutionStart', () => {
  describe('括弧と演算子の境界を読む場合', () => {
    test('隣接するプロセス置換の開始を認識する', () => {
      const { tokens } = Lexer.tokenize('<(print value)');

      expect(isProcessSubstitutionStart(tokens, 0)).toBe(true);
    });

    test('空白で離れていれば置換として扱わない', () => {
      const { tokens } = Lexer.tokenize('< (print value)');

      expect(isProcessSubstitutionStart(tokens, 0)).toBe(false);
    });
  });
});
