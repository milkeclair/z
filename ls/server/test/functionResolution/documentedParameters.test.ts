import { describe, expect, test } from 'vitest';
import { documentedParameters } from '../../src/functionResolution/documentedParameters';
import { hydrateFixture } from '../support/hydrateFixture';

describe('documentedParameters', () => {
  describe('関数ドキュメントから引数を読み取る場合', () => {
    test('表示用の並べ替えをせず宣言順を保持する', () => {
      const file = hydrateFixture({
        file: 'example.zsh',
        content: '# $option: named\n# $2: second\n# $1: first\nhelper() { : }',
      });

      expect(documentedParameters(file.indexes.definitions[0])).toMatchObject([
        { kind: 'named', name: 'option' },
        { kind: 'positional', position: 2 },
        { kind: 'positional', position: 1 },
      ]);
    });
  });
});
