import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { isParenthesizedWordStart } from '../../../../src/zshParser/parser/boundary/parenthesizedWordStart';
import { createTokenTextIndex } from '../../../../src/zshParser/source/tokenTextIndex';

describe('isParenthesizedWordStart', () => {
  describe('単語にできる括弧の範囲を判定する場合', () => {
    test('対応する閉じ括弧のある範囲を認識する', () => {
      const { tokens } = Lexer.tokenize('(foo|bar)');

      expect(isParenthesizedWordStart({ tokens, tokenText: createTokenTextIndex(tokens) }, 0)).toBe(
        true,
      );
    });

    test('閉じ括弧がない場合に単語と判定しない', () => {
      const { tokens } = Lexer.tokenize('(foo|bar');

      expect(isParenthesizedWordStart({ tokens, tokenText: createTokenTextIndex(tokens) }, 0)).toBe(
        false,
      );
    });
  });
});
