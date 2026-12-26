import { describe, expect, test } from 'vitest';
import { missingArguments } from '../../src/functionResolution/missingArguments';
import { parameterFixture } from '../support/parameterFixture';

describe('missingArguments', () => {
  describe('位置番号・名前の契約を確認する場合', () => {
    test('必須の不足だけを宣言順に返す', () => {
      const higherPosition = 4;
      const lowerPosition = 2;
      const parameters = [
        parameterFixture({ kind: 'named', name: 'second' }),
        parameterFixture({ kind: 'positional', position: higherPosition }),
        parameterFixture({ kind: 'named', name: 'ignored', optional: true }),
        parameterFixture({ kind: 'positional', position: lowerPosition }),
        parameterFixture({ kind: 'positional', position: 1 }),
        parameterFixture({ kind: 'named', name: 'present' }),
        parameterFixture({ kind: 'named', name: 'first' }),
        parameterFixture({ kind: 'rest', name: '@' }),
      ];

      expect(missingArguments(parameters, { named: new Set(['present']), positional: 1 })).toEqual({
        positional: [higherPosition, lowerPosition],
        named: ['second', 'first'],
      });
    });
  });
});
