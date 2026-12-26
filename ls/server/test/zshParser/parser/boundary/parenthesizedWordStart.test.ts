import { describe, expect, test } from 'vitest';
import { startsParenthesizedWord } from '../../../../src/zshParser/parser/boundary/parenthesizedWordStart';
import { tokenSourceFixture } from '../../../support/tokenSourceFixture';

describe('startsParenthesizedWord', () => {
  describe('単語にできる括弧の範囲を判定する場合', () => {
    test('対応する閉じ括弧のある範囲を認識する', () => {
      const source = tokenSourceFixture('(foo|bar)');

      expect(startsParenthesizedWord(source, 0)).toBe(true);
    });

    test('閉じ括弧がない場合に単語と判定しない', () => {
      const source = tokenSourceFixture('(foo|bar');

      expect(startsParenthesizedWord(source, 0)).toBe(false);
    });
  });
});
