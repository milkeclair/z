import { describe, expect, test } from 'vitest';
import { parameterName } from '../../../src/connection/ast/parameterReference';

describe('parameterName', () => {
  describe('直接参照される引数名を読み取る場合', () => {
    test('位置引数と可変長引数の表記を保持する', () => {
      expect(parameterName({ kind: 'positional', name: '01', braced: false })).toBe('01');
      expect(parameterName({ kind: 'all', name: '@', braced: false })).toBe('@');
      expect(parameterName({ kind: 'all', name: '*', braced: false })).toBe('*');
    });

    test('変数の添字を名前付き引数として読み取る', () => {
      expect(
        parameterName({ kind: 'subscript', base: 'args', key: 'option', keyKind: 'named' }),
      ).toBe('option');
      expect(
        parameterName({ kind: 'subscript', base: 'args', key: '01', keyKind: 'numeric' }),
      ).toBe('01');
    });

    test('普通の変数名や分類できない参照を直接の引数とみなさない', () => {
      expect(parameterName({ kind: 'named', name: 'alias', braced: false })).toBeNull();
      expect(parameterName(null)).toBeNull();
    });
  });
});
