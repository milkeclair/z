import { describe, expect, test } from 'vitest';
import { textPosition } from '../../../src/zshParser/source/textPosition';

describe('textPosition', () => {
  describe('物理的なUTF-16オフセットを行と列に変換する場合', () => {
    test('CRLFと単独CR・LFが混在するテキストの行位置を求める', () => {
      const first = '😀\r\n';
      const second = 'x\r';
      const third = 'y\n';
      const last = 'z';

      const secondEnd = first.length + second.length;
      const lastStart = secondEnd + third.length;
      const starts = [0, first.length, secondEnd, lastStart];

      expect(textPosition(starts, first.length)).toEqual({
        offset: first.length,
        line: 1,
        character: 0,
      });
      expect(textPosition(starts, lastStart + last.length)).toEqual({
        offset: lastStart + last.length,
        line: 3,
        character: 1,
      });
    });

    test('末尾の改行の直後は次の行の先頭になる', () => {
      const text = 'a\n';

      expect(textPosition([0, text.length], text.length)).toEqual({
        offset: text.length,
        line: 1,
        character: 0,
      });
    });

    test('CRLFの途中の物理位置はLFを消費するまでは前の行にある', () => {
      const prefix = 'A\r';
      const complete = `${prefix}\n`;

      expect(textPosition([0, complete.length], prefix.length)).toEqual({
        offset: prefix.length,
        line: 0,
        character: prefix.length,
      });
    });
  });
});
