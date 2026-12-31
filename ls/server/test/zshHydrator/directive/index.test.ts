import { describe, expect, test } from 'vitest';
import { parseDirective } from '../../../src/zshHydrator/directive';
import { parseSource } from '../../support/parseSource';
import { rangeFixture } from '../../support/rangeFixture';

describe('parseDirective', () => {
  describe('コメントにディレクティブがある場合', () => {
    test('タブと複数の文字単位を含む引数の元の範囲を保持する', () => {
      const source = 'echo before\r\n# custom:\tignore\t桜🌸\tlast\r\n';
      const comment = parseSource(source).ast.comments[0];
      const directive = parseDirective({ comment }, { directiveNamespaces: ['custom'] })?.read();

      const first = source.indexOf('桜🌸');
      const last = source.indexOf('last');

      expect(directive).toMatchObject({
        namespace: 'custom',
        invocation: {
          command: 'ignore',
          arguments: [
            {
              value: '桜🌸',
              range: rangeFixture(source, { start: first, end: first + '桜🌸'.length }),
            },
            {
              value: 'last',
              range: rangeFixture(source, { start: last, end: last + 'last'.length }),
            },
          ],
        },
      });
    });

    test('引数を持たない名前空間だけのディレクティブを保持する', () => {
      const comment = parseSource('# zls:  \n').ast.comments[0];

      expect(parseDirective({ comment })?.read()).toMatchObject({
        namespace: 'zls',
        invocation: null,
      });
    });
  });
});

describe('parseDirective', () => {
  describe('ディレクティブの名前空間だけを判定する場合', () => {
    test('設定された名前空間を使用し、既定の名前空間を混在させない', () => {
      const options = { directiveNamespaces: ['custom'] };

      expect(
        parseDirective({ comment: parseSource('# custom: ignore').ast.comments[0] }, options)
          ?.namespace,
      ).toBe('custom');
      expect(
        parseDirective({ comment: parseSource('# zls: ignore').ast.comments[0] }, options),
      ).toBeNull();
    });
  });
});
