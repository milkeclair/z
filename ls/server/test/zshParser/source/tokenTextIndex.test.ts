import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../src/zshParser/lexer';
import {
  indexTokenText,
  tokenIndexAtLength,
  tokenTextFrom,
} from '../../../src/zshParser/source/tokenTextIndex';

describe('indexTokenText', () => {
  describe('字句を連結した文字列の位置を求める場合', () => {
    test('物理的な座標に間隔があっても文字列のUTF-16長で索引を作る', () => {
      const { tokens } = Lexer.tokenize('a 😀 b');
      const physicalOrigin = 50;
      const adjusted = tokens.map((token) => ({
        ...token,
        range: {
          start: { ...token.range.start, offset: token.range.start.offset + physicalOrigin },
          end: { ...token.range.end, offset: token.range.end.offset + physicalOrigin },
        },
      }));
      const tokenText = indexTokenText(adjusted);
      const emoji = adjusted.findIndex((token) => token.value === '😀');

      expect(tokenText.text).toBe('a 😀 b');
      expect(tokenText.ends).toEqual([
        'a'.length,
        'a '.length,
        'a 😀'.length,
        'a 😀 '.length,
        'a 😀 b'.length,
        'a 😀 b'.length,
      ]);
      expect(tokenTextFrom({ tokens: adjusted, tokenText }, emoji)).toBe('😀 b');
      expect(
        tokenIndexAtLength({ source: { tokens: adjusted, tokenText }, index: emoji, length: 2 }),
      ).toBe(emoji);
    });

    test('字句がなければ空の文字列と索引を返す', () => {
      expect(indexTokenText([])).toEqual({ text: '', ends: [] });
    });

    test('空の文書では長さ0の終端字句を索引に残す', () => {
      const { tokens } = Lexer.tokenize('');

      expect(indexTokenText(tokens)).toEqual({ text: '', ends: [0] });
    });
  });
});

describe('tokenTextFrom', () => {
  describe('回復のため一時的に字句列が短縮された場合', () => {
    test('元の索引を共有しても現在の終端より後ろの文字列を含めない', () => {
      const { tokens } = Lexer.tokenize('print a\nnext');
      const tokenText = indexTokenText(tokens);
      const next = tokens.findIndex((token) => token.value === 'next');
      const current = [...tokens.slice(0, next), tokens[tokens.length - 1]];

      expect(tokenTextFrom({ tokens: current, tokenText }, 0)).toBe('print a\n');
      expect(
        tokenIndexAtLength({
          source: { tokens: current, tokenText },
          index: 0,
          length: 'print a\n'.length,
        }),
      ).toBe(next - 1);
      expect(
        tokenIndexAtLength({
          source: { tokens: current, tokenText },
          index: 0,
          length: tokenText.text.length,
        }),
      ).toBeNull();
    });
  });
});
