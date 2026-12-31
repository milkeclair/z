import { describe, expect, test } from 'vitest';
import { cursorAt } from '../../../src/connection/ast/cursor';
import { functionAt } from '../../../src/connection/ast/functionContext';
import { cursorFixture } from '../../support/cursorFixture';
import { projectedFixture } from '../../support/projectedFixture';

function cursorFor(source: string) {
  const cursor = cursorAt(cursorFixture(source));

  if (!cursor) {
    throw new Error('cursor expected');
  }

  return cursor;
}

describe('functionAt', () => {
  describe('カーソルが指す関数の定義を選ぶ場合', () => {
    test('文書固有の定義があればプロジェクトの同名定義より優先する', () => {
      const { targets } = projectedFixture({
        file: 'project.zsh',
        content: 'helper() { : }',
      });
      const cursor = cursorFor('helper() { : }\nhel¦per');

      expect(functionAt({ projectTargets: targets, cursor, role: 'name' })).toBe(
        cursor.documentTargets?.get('helper')?.[0],
      );
    });

    test('定義の名前上ではその定義を選ぶ', () => {
      const cursor = cursorFor('hel¦per() { : }');

      expect(functionAt({ projectTargets: new Map(), cursor, role: 'name' })).toBe(
        cursor.documentTargets?.get('helper')?.[0],
      );
    });
  });
});

describe('functionAt', () => {
  describe('カーソルを含む関数を選ぶ場合', () => {
    test('外側ではなく最も内側の関数定義を返す', () => {
      const cursor = cursorFor('outer() { inner() { print va¦lue } }');

      expect(functionAt({ projectTargets: new Map(), cursor, role: 'owner' })).toBe(
        cursor.documentTargets?.get('inner')?.[0],
      );
    });
  });
});
