import { describe, expect, test } from 'vitest';
import { textLineStarts, textPosition } from '../../src/embeddedSource/textCoordinates';

describe('textPosition', () => {
  describe('改行方式とUTF-16の位置を対応付ける場合', () => {
    test('CRLF・単独CR・絵文字の行位置をUTF-16で求める', () => {
      const text = '😀\r\nx\ry\nz';
      const starts = textLineStarts(text);

      expect(starts).toEqual([0, 4, 6, 8]);
      expect(textPosition(starts, 4)).toEqual({ offset: 4, line: 1, character: 0 });
      expect(textPosition(starts, 9)).toEqual({ offset: 9, line: 3, character: 1 });
    });
    test('空の原文と末尾の改行の次の行頭を保持する', () => {
      expect(textLineStarts('')).toEqual([0]);
      expect(textLineStarts('\r\n\r\n\r')).toEqual([0, 2, 4, 5]);
      expect(textPosition(textLineStarts('a\n'), 2)).toEqual({
        offset: 2,
        line: 1,
        character: 0,
      });
    });
  });
});
