import { describe, expect, test } from 'vitest';
import { missingArguments } from '../../src/functionResolution/missingArguments';
import type { FunctionParameter } from '../../src/zshHydrator/contracts';

describe('missingArguments', () => {
  describe('位置番号・名前の契約を確認する場合', () => {
    test('必須の不足だけを宣言順に返す', () => {
      const parameters: readonly FunctionParameter[] = [
        { kind: 'named', name: 'second', optional: false, description: '', code: null },
        { kind: 'positional', position: 4, optional: false, description: '', code: null },
        { kind: 'named', name: 'ignored', optional: true, description: '', code: null },
        { kind: 'positional', position: 2, optional: false, description: '', code: null },
        { kind: 'positional', position: 1, optional: false, description: '', code: null },
        { kind: 'named', name: 'present', optional: false, description: '', code: null },
        { kind: 'named', name: 'first', optional: false, description: '', code: null },
        { kind: 'rest', name: '@', optional: false, description: '', code: null },
      ];

      expect(missingArguments(parameters, { named: new Set(['present']), positional: 1 })).toEqual({
        positional: [4, 2],
        named: ['second', 'first'],
      });
    });
  });
});
