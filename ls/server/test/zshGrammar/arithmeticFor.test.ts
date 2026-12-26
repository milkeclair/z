import { describe, expect, test } from 'vitest';
import { hasThreeClauses } from '../../src/zshGrammar/arithmeticFor';

describe('hasThreeClauses', () => {
  describe('算術forの節を調べる場合', () => {
    test('外側の二つのセミコロンだけを数える', () => {
      expect(hasThreeClauses('(( i = $(echo a; echo b); i < 3; i++ ))')).toBe(true);
      expect(hasThreeClauses('(( i = "a;b"; i < 3; i++ ))')).toBe(true);
    });

    test('節の不足と過剰を拒否する', () => {
      expect(hasThreeClauses('(( i = 0; i++ ))')).toBe(false);
      expect(hasThreeClauses('(( i = 0; i < 3; i++; i-- ))')).toBe(false);
    });
  });
});
