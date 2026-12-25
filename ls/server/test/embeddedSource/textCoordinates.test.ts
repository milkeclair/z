import { describe, expect, test } from 'vitest';
import { textLineStarts, textPosition } from '../../src/embeddedSource/textCoordinates';

describe('textPosition', () => {
  describe('改行方式とUTF-16の位置を対応付ける場合', () => {
    test('CRLF・単独CR・絵文字の行位置をUTF-16で求める', () => {
      const first = '😀\r\n';
      const second = 'x\r';
      const third = 'y\n';
      const text = `${first}${second}${third}z`;

      const starts = textLineStarts(text);
      const secondEnd = first.length + second.length;

      expect(starts).toEqual([0, first.length, secondEnd, secondEnd + third.length]);
      expect(textPosition(starts, first.length)).toEqual({
        offset: first.length,
        line: 1,
        character: 0,
      });
      expect(textPosition(starts, text.length)).toEqual({
        offset: text.length,
        line: 3,
        character: 1,
      });
    });
    test('空の原文と末尾の改行の次の行頭を保持する', () => {
      expect(textLineStarts('')).toEqual([0]);
      const crlf = '\r\n';
      const text = `${crlf}${crlf}\r`;

      expect(textLineStarts(text)).toEqual([0, crlf.length, crlf.length * 2, text.length]);
      expect(textPosition(textLineStarts('a\n'), 2)).toEqual({
        offset: 2,
        line: 1,
        character: 0,
      });
    });
  });
});
