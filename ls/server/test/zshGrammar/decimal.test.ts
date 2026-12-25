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
      expect(readDecimal(expression, 1)).toBe('$0012'.length);
    });

    test('開始位置が数字でなければnullを返す', () => {
      expect(readDecimal('$abc', 1)).toBeNull();
      expect(readDecimal('９')).toBeNull();
      expect(readDecimal('-12')).toBeNull();
    });

    test('空文字列は数字列ではない', () => {
      expect(readDecimal('')).toBeNull();
    });
  });
});
