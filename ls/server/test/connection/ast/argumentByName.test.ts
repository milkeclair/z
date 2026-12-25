import { describe, expect, test } from 'vitest';
import { argumentByName } from '../../../src/connection/ast/argumentByName';
import type { FunctionParameter } from '../../../src/zshHydrator/contracts';

describe('argumentByName', () => {
  describe('文書化された引数を名前から選ぶ場合', () => {
    const first: FunctionParameter = {
      kind: 'positional',
      position: 1,
      optional: false,
      description: 'first',
      code: null,
    };
    const option: FunctionParameter = {
      kind: 'named',
      name: 'option',
      optional: true,
      description: 'option',
      code: null,
    };
    const parameters = [first, option];

    test('位置引数を数値で比較する', () => {
      expect(argumentByName(parameters, '01')).toBe(first);
    });

    test('名前付き引数はそのままの名前で比較する', () => {
      expect(argumentByName(parameters, 'option')).toBe(option);
      expect(argumentByName(parameters, 'missing')).toBeNull();
    });
  });
});
