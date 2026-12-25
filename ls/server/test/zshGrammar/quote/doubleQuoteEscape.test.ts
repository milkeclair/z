import { describe, expect, test } from 'vitest';
import { isDoubleEscape } from '../../../src/zshGrammar/quote/doubleQuoteEscape';

describe('isDoubleEscape', () => {
  describe('二重引用内でバックスラッシュの扱いを判定する場合', () => {
    test('展開や引用符、改行を特別に扱い、普通の文字は扱わない', () => {
      expect(['$', '"', '\\', '\n', '`'].every(isDoubleEscape)).toBe(true);
      expect(isDoubleEscape('a')).toBe(false);
    });
  });
});
