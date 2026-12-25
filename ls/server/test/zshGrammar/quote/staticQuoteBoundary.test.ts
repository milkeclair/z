import { describe, expect, test } from 'vitest';
import { staticQuoteBoundary } from '../../../src/zshGrammar/quote/staticQuoteBoundary';

describe('staticQuoteBoundary', () => {
  describe('静的リテラルの引用境界を判定する場合', () => {
    test('単一・二重・ANSIの開始引用符の幅を区別する', () => {
      expect(staticQuoteBoundary({ raw: "'value", index: 0, quote: '' })).toEqual({
        quote: "'",
        width: 1,
      });
      expect(staticQuoteBoundary({ raw: '"value', index: 0, quote: '' })).toEqual({
        quote: '"',
        width: 1,
      });
      expect(staticQuoteBoundary({ raw: "$'value", index: 0, quote: '' })).toEqual({
        quote: 'ansi',
        width: 2,
      });
    });

    test('別種類の引用符やバッククォートは静的な引用境界にしない', () => {
      expect(staticQuoteBoundary({ raw: '"value', index: 0, quote: "'" })).toBeNull();
      expect(staticQuoteBoundary({ raw: '`value', index: 0, quote: '' })).toBeNull();
      expect(staticQuoteBoundary({ raw: "'", index: 0, quote: 'ansi' })).toEqual({
        quote: '',
        width: 1,
      });
    });
  });
});
