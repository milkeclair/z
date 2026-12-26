import { describe, expect, test, vi } from 'vitest';
import { decodeDelimiter } from '../../../src/zshGrammar/delimiters/decodeDelimiter';

describe('decodeDelimiter', () => {
  describe('終端語の引用とタブを解釈する場合', () => {
    test('タブ除去指定がある場合に引用を外して先頭のタブを除去する', () => {
      const readRegion = vi
        .fn<Parameters<typeof decodeDelimiter>[0]['readRegion']>()
        .mockReturnValue(null);
      const raw = '"\tEOF"';

      expect(decodeDelimiter({ raw, shouldStripTabs: true, readRegion })).toEqual({
        delimiter: 'EOF',
        quoted: true,
      });
      expect(decodeDelimiter({ raw, shouldStripTabs: false, readRegion })).toEqual({
        delimiter: '\tEOF',
        quoted: true,
      });
      expect(readRegion).not.toHaveBeenCalled();
    });
  });
});
