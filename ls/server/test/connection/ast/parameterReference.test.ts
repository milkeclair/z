import { describe, expect, test } from 'vitest';
import { parameterName } from '../../../src/connection/ast/parameterReference';

describe('parameterName', () => {
  describe('直接参照される引数名を読み取る場合', () => {
    test('位置引数と可変長引数の表記を保持する', () => {
      expect(parameterName('$01')).toBe('01');
      expect(parameterName('$@')).toBe('@');
      expect(parameterName('$*')).toBe('*');
    });

    test('変数の添字を名前付き引数として読み取る', () => {
      expect(parameterName('$args[option]')).toBe('option');
      expect(parameterName('$args[01]')).toBe('01');
    });

    test('普通の変数名や動的な添字は直接の引数参照とみなさない', () => {
      expect(parameterName('$alias')).toBeNull();
      expect(parameterName('$args[bad-key]')).toBeNull();
      expect(parameterName('$args[]')).toBeNull();
    });
  });
});
