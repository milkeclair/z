import { describe, expect, test } from 'vitest';
import { indexTextRanges } from '../../../src/zshParser/source/textRangeIndex';

describe('indexTextRanges', () => {
  describe('同じ原文から範囲を取得する場合', () => {
    test('開始位置が文書の途中でもUTF-16の座標を返す', () => {
      const rangeAt = indexTextRanges({ offset: 10, line: 4, character: 5 }, 'A🌸B');

      expect(rangeAt('A'.length, 'A🌸'.length)).toEqual({
        start: { offset: 11, line: 4, character: 6 },
        end: { offset: 13, line: 4, character: 8 },
      });
    });

    test('CRLF、CR、LFが混在しても行と列を取得する', () => {
      const rangeAt = indexTextRanges({ offset: 10, line: 4, character: 5 }, 'a\r\nb\rc\nd');

      expect(rangeAt('a\r\n'.length, 'a\r\nb\rc\n'.length)).toEqual({
        start: { offset: 13, line: 5, character: 0 },
        end: { offset: 17, line: 7, character: 0 },
      });
      expect(rangeAt('a\r\nb\r'.length, 'a\r\nb\rc'.length)).toEqual({
        start: { offset: 15, line: 6, character: 0 },
        end: { offset: 16, line: 6, character: 1 },
      });
    });

    test('CRLFの途中の範囲も接頭辞の座標として取得する', () => {
      const rangeAt = indexTextRanges({ offset: 10, line: 4, character: 5 }, 'A\r\nB');

      expect(rangeAt('A\r'.length, 'A\r\n'.length)).toEqual({
        start: { offset: 12, line: 5, character: 0 },
        end: { offset: 13, line: 5, character: 0 },
      });
    });

    test('空の原文は開始位置を保持する', () => {
      const start = { offset: 10, line: 4, character: 5 };
      const rangeAt = indexTextRanges(start, '');

      expect(rangeAt(0, 0)).toEqual({ start, end: start });
    });
  });
});
