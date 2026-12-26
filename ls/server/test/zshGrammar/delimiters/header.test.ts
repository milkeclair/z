import { describe, expect, test, vi } from 'vitest';
import { readHeader } from '../../../src/zshGrammar/delimiters/header';
import type { RegionReader } from '../../../src/zshGrammar/delimiters/regionReader';

describe('readHeader', () => {
  describe('ヒアドキュメント終端語を読む場合', () => {
    test('CRLF継続と水平空白を越え、引用とタブ除去指定を保持する', () => {
      const text = "<<-\\\r\n \t'EOF' tail";
      const readRegion = vi.fn<RegionReader>().mockReturnValue(null);

      expect(readHeader({ text, readRegion }, 0)).toEqual({
        delimiter: 'EOF',
        quoted: true,
        stripTabs: true,
        end: text.indexOf(' tail'),
      });
      expect(readRegion).not.toHaveBeenCalled();
    });

    test('終端語に現れるコマンド置換は全体の原文と終端語自身の原文で区別して読み取る', () => {
      const raw = '"a$(print b)"';
      const text = `<<${raw} tail`;
      const readRegion = vi
        .fn<RegionReader>()
        .mockReturnValueOnce(text.indexOf(')') + 1)
        .mockReturnValueOnce(raw.indexOf(')') + 1);

      expect(readHeader({ text, readRegion }, 0)).toEqual({
        delimiter: 'a$(print b)',
        quoted: true,
        stripTabs: false,
        end: text.indexOf(' tail'),
      });
      expect(readRegion).toHaveBeenCalledTimes(2);
      expect(readRegion).toHaveBeenNthCalledWith(1, {
        text,
        start: text.indexOf('('),
        kind: 'paren',
      });
      expect(readRegion).toHaveBeenNthCalledWith(2, {
        text: raw,
        start: raw.indexOf('('),
        kind: 'paren',
      });
    });

    test('未完成の引用では終端語を返さない', () => {
      const readRegion = vi.fn<RegionReader>().mockReturnValue(null);

      expect(readHeader({ text: "<<'EOF", readRegion }, 0)).toBeNull();
      expect(readHeader({ text: '<<$(incomplete', readRegion }, 0)).toBeNull();
    });
  });
});
