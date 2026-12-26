import { describe, expect, test } from 'vitest';
import { readOperatorPrefix } from '../../../../src/zshParser/lexer/operator';

describe('readOperatorPrefix', () => {
  describe('演算子の候補を先頭文字で絞る場合', () => {
    test('同じ先頭文字なら最長の演算子を優先する', () => {
      expect(readOperatorPrefix('&>>file', 0)).toEqual({ kind: 'redirect', value: '&>>' });
      expect(readOperatorPrefix('<<-EOF', 0)).toEqual({ kind: 'redirect', value: '<<-' });
      expect(readOperatorPrefix('&&next', 0)).toEqual({ kind: 'andIf', value: '&&' });
    });

    test('指定した位置にある演算子を読み取る', () => {
      const source = 'echo[[expression';
      expect(readOperatorPrefix(source, 'echo'.length)).toEqual({
        kind: 'conditionStart',
        value: '[[',
      });
    });

    test('候補を持たない文字やEOFではnullを返す', () => {
      const source = 'word';
      expect(readOperatorPrefix(source, 0)).toBeNull();
      expect(readOperatorPrefix(source, source.length)).toBeNull();
    });
  });
});
