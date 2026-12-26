import { describe, expect, test } from 'vitest';
import { containsCursor } from '../../../src/connection/ast/cursorRange';

describe('containsCursor', () => {
  describe('入力中のカーソルを範囲へ対応させる場合', () => {
    test('構文範囲の終端も選択可能な位置とみなす', () => {
      const start = { offset: 0, line: 0, character: 0 };
      const end = { offset: 1, line: 0, character: 1 };
      const range = { start, end };

      expect(containsCursor(range, start.offset)).toBe(true);
      expect(containsCursor(range, end.offset)).toBe(true);
      expect(containsCursor(range, end.offset + 1)).toBe(false);
    });
  });
});
