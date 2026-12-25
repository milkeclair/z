import { describe, expect, test } from 'vitest';
import { lineBreaks } from '../../../src/zshParser/source/lineBreaks';

describe('lineBreaks', () => {
  describe('原文の一部分から改行を読み取る場合', () => {
    test('範囲の末尾でCRLFが分断されても次のLFまで改行にしない', () => {
      const source = 'a\r\nb\rc\n';

      expect([...lineBreaks(source, { start: 0, end: 2 })]).toEqual([]);
      expect([...lineBreaks(source, { start: 2, end: 6 })]).toEqual([3, 5]);
      expect([...lineBreaks(source)]).toEqual([3, 5, 7]);
    });

    test('改行の位置をUTF-16で数える', () => {
      expect([...lineBreaks('🌸\r\n🌸\n')]).toEqual([4, 7]);
    });
  });
});
