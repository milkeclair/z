import { describe, expect, test } from 'vitest';
import { rangeWithinText } from '../../../src/zshParser/source/rangeWithinText';

describe('rangeWithinText', () => {
  describe('複数行でUTF-16単位の範囲を求める場合', () => {
    test('CRLFを一つの改行とし、サロゲートペアを二単位として計算する', () => {
      const range = {
        start: { offset: 10, line: 4, character: 5 },
        end: { offset: 16, line: 5, character: 3 },
      };
      const text = 'A\r\n🌸B';

      const result = rangeWithinText({ range, text }, { start: 3, end: 6 });

      expect(result).toEqual({
        start: { offset: 13, line: 5, character: 0 },
        end: { offset: 16, line: 5, character: 3 },
      });
    });
  });
});
