import { describe, expect, test } from 'vitest';
import { shellQuoteBoundary } from '../../../src/zshGrammar/quote/shellQuoteBoundary';

describe('shellQuoteBoundary', () => {
  describe('単語の字句境界を判定する場合', () => {
    test('バッククォートを開始と閉じの境界にする', () => {
      expect(shellQuoteBoundary({ raw: '`', index: 0, quote: '' })).toEqual({
        quote: '`',
        width: 1,
      });
      expect(shellQuoteBoundary({ raw: '`', index: 0, quote: '`' })).toEqual({
        quote: '',
        width: 1,
      });
      expect(shellQuoteBoundary({ raw: "'", index: 0, quote: '`' })).toBeNull();
    });

    test('静的な引用境界の規則も共有する', () => {
      expect(shellQuoteBoundary({ raw: "$'", index: 0, quote: '' })).toEqual({
        quote: 'ansi',
        width: 2,
      });
    });
  });
});
