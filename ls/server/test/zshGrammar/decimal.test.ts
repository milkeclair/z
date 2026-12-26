import { describe, expect, test } from 'vitest';
import { readDecimal } from '../../src/zshGrammar/decimal';

describe('readDecimal', () => {
  describe('10進数字列を読み取る場合', () => {
    test('0から9を読み取る', () => {
      expect(readDecimal('0')).toBe(1);
      expect(readDecimal('9')).toBe(1);
    });

    test('指定位置から数字が途切れる位置までを読み取る', () => {
      const expression = '$0012abc';
      expect(readDecimal(expression, { start: 1 })).toBe('$0012'.length);
    });

    test('開始位置が数字でなければnullを返す', () => {
      expect(readDecimal('$abc', { start: 1 })).toBeNull();
      expect(readDecimal('９')).toBeNull();
      expect(readDecimal('-12')).toBeNull();
    });

    test('空文字列は数字列ではない', () => {
      expect(readDecimal('')).toBeNull();
    });
  });

  describe('行継続を明示的に読み飛ばす場合', () => {
    test('数字列の途中の行継続を含む物理終端を返す', () => {
      const number = '1\\\n2';
      expect(readDecimal(number, { skipContinuations: true })).toBe(number.length);
      expect(readDecimal(number)).toBe(1);
    });

    test('数字列の後の行継続は含めない', () => {
      expect(readDecimal('1\\\na', { skipContinuations: true })).toBe(1);
      expect(readDecimal('\\\n1', { skipContinuations: true })).toBeNull();
    });
  });
});
