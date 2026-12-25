import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../src/zshParser/lexer';
import { textForRange } from '../../../src/zshParser/source/textForRange';

function range(start: number, end: number) {
  return {
    start: { offset: start, line: 0, character: start },
    end: { offset: end, line: 0, character: end },
  };
}

describe('textForRange', () => {
  describe('原文の一部分を復元する場合', () => {
    test('両端が字句の途中でも指定された文字だけを返す', () => {
      const prefix = 'pr';
      const selection = 'int val';
      const { tokens } = Lexer.tokenize(`${prefix}${selection}ue`);

      expect(textForRange(tokens, range(prefix.length, prefix.length + selection.length))).toBe(
        selection,
      );
    });

    test('改行と絵文字をUTF-16の範囲で復元する', () => {
      const prefix = 'print ';
      const selection = '😀\r\nne';
      const { tokens } = Lexer.tokenize(`${prefix}${selection}xt`);

      expect(textForRange(tokens, range(prefix.length, prefix.length + selection.length))).toBe(
        selection,
      );
    });

    test('空の範囲と文書末尾を空文字列として扱う', () => {
      const content = 'print value';
      const { tokens } = Lexer.tokenize(content);

      const midToken = 'pri'.length;

      expect(textForRange(tokens, range(midToken, midToken))).toBe('');
      expect(textForRange(tokens, range(content.length, content.length))).toBe('');
    });
  });
});
