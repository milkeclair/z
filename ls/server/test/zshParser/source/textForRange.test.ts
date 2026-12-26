import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../src/zshParser/lexer';
import { textForRange } from '../../../src/zshParser/source/textForRange';
import { rangeFixture } from '../../support/rangeFixture';

describe('textForRange', () => {
  describe('原文の一部分を復元する場合', () => {
    test('両端が字句の途中でも指定された文字だけを返す', () => {
      const prefix = 'pr';
      const selection = 'int val';
      const content = `${prefix}${selection}ue`;
      const { tokens } = Lexer.tokenize(content);
      const range = rangeFixture(content, {
        start: prefix.length,
        end: prefix.length + selection.length,
      });

      expect(textForRange(tokens, range)).toBe(selection);
    });

    test('改行と絵文字をUTF-16の範囲で復元する', () => {
      const prefix = 'print ';
      const selection = '😀\r\nne';
      const content = `${prefix}${selection}xt`;
      const { tokens } = Lexer.tokenize(content);
      const range = rangeFixture(content, {
        start: prefix.length,
        end: prefix.length + selection.length,
      });

      expect(range.end.line).toBe(1);
      expect(range.end.character).toBe('ne'.length);
      expect(textForRange(tokens, range)).toBe(selection);
    });

    test('空の範囲と文書末尾を空文字列として扱う', () => {
      const content = 'print value';
      const { tokens } = Lexer.tokenize(content);

      const midToken = 'pri'.length;

      expect(textForRange(tokens, rangeFixture(content, { start: midToken, end: midToken }))).toBe(
        '',
      );
      expect(
        textForRange(tokens, rangeFixture(content, { start: content.length, end: content.length })),
      ).toBe('');
    });
  });
});
