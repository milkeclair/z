import { describe, expect, test } from 'vitest';
import { hereDocEnd } from '../../../src/zshGrammar/hereDocument';

describe('hereDocEnd', () => {
  describe('論理的な終端行を読む場合', () => {
    test('引用しない場合は継続改行を越えて物理範囲を返す', () => {
      const text = 'body\r\nEO\\\r\nF\r\nrest';

      expect(
        hereDocEnd({
          text,
          start: 0,
          rules: { delimiter: 'EOF', quoted: false, stripTabs: false },
        }),
      ).toEqual({ start: text.indexOf('EO'), end: text.indexOf('rest') });
    });

    test('引用している場合は継続改行を終端の一部として解釈しない', () => {
      const text = 'EO\\\nF\nEOF\nrest';

      expect(
        hereDocEnd({ text, start: 0, rules: { delimiter: 'EOF', quoted: true, stripTabs: false } }),
      ).toEqual({ start: text.indexOf('EOF'), end: text.indexOf('rest') });
    });

    test('途中で不一致になった長い本文ではなくタブ付きの終端行を返す', () => {
      const unmatchedTailLength = 1000;
      const text = `EOx${'a'.repeat(unmatchedTailLength)}\n\tEOF\nrest`;

      expect(
        hereDocEnd({ text, start: 0, rules: { delimiter: 'EOF', quoted: false, stripTabs: true } }),
      ).toEqual({ start: text.indexOf('\tEOF'), end: text.indexOf('rest') });
    });
  });
});
