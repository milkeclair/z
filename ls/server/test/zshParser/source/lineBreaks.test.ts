import { describe, expect, test } from 'vitest';
import { lineBreaks } from '../../../src/zshParser/source/lineBreaks';

describe('lineBreaks', () => {
  describe('原文の一部分から改行を読み取る場合', () => {
    test('範囲の末尾でCRLFが分断されても次のLFまで改行にしない', () => {
      const first = 'a\r\n';
      const second = 'b\r';
      const third = 'c\n';
      const source = `${first}${second}${third}`;

      const split = first.length - 1;
      const secondEnd = first.length + second.length;

      expect([...lineBreaks(source, { start: 0, end: split })]).toEqual([]);
      expect([...lineBreaks(source, { start: split, end: secondEnd + 1 })]).toEqual([
        first.length,
        secondEnd,
      ]);
      expect([...lineBreaks(source)]).toEqual([first.length, secondEnd, source.length]);
    });

    test('改行の位置をUTF-16で数える', () => {
      const first = '🌸\r\n';
      const source = `${first}🌸\n`;

      expect([...lineBreaks(source)]).toEqual([first.length, source.length]);
    });
  });
});
