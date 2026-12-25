import { describe, expect, test } from 'vitest';
import { createTextRangeIndex } from '../../../src/zshParser/source/textRangeIndex';

describe('createTextRangeIndex', () => {
  describe('同じ原文から範囲を取得する場合', () => {
    test('開始位置が文書の途中でもUTF-16の座標を返す', () => {
      const rangeAt = createTextRangeIndex({ offset: 10, line: 4, character: 5 }, 'A🌸B');

      expect(rangeAt(1, 3)).toEqual({
        start: { offset: 11, line: 4, character: 6 },
        end: { offset: 13, line: 4, character: 8 },
      });
    });

    test('CRLF、CR、LFが混在しても行と列を取得する', () => {
      const rangeAt = createTextRangeIndex({ offset: 10, line: 4, character: 5 }, 'a\r\nb\rc\nd');

      expect(rangeAt(3, 7)).toEqual({
        start: { offset: 13, line: 5, character: 0 },
        end: { offset: 17, line: 7, character: 0 },
      });
      expect(rangeAt(5, 6)).toEqual({
        start: { offset: 15, line: 6, character: 0 },
        end: { offset: 16, line: 6, character: 1 },
      });
    });

    test('CRLFの途中の範囲も接頭辞の座標として取得する', () => {
      const rangeAt = createTextRangeIndex({ offset: 10, line: 4, character: 5 }, 'A\r\nB');

      expect(rangeAt(2, 3)).toEqual({
        start: { offset: 12, line: 5, character: 0 },
        end: { offset: 13, line: 5, character: 0 },
      });
    });

    test('空の原文は開始位置を保持する', () => {
      const start = { offset: 10, line: 4, character: 5 };
      const rangeAt = createTextRangeIndex(start, '');

      expect(rangeAt(0, 0)).toEqual({ start, end: start });
    });
  });
});
