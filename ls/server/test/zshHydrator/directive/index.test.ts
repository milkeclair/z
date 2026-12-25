import { describe, expect, test } from 'vitest';
import { findDirectiveNamespace, parseDirective } from '../../../src/zshHydrator/directive';
import { parse } from '../../zshParser/parser/helper';

describe('parseDirective', () => {
  describe('コメントにディレクティブがある場合', () => {
    test('タブと複数の文字単位を含む引数の元の範囲を保持する', () => {
      const source = 'echo before\r\n# custom:\tignore\t桜🌸\tlast\r\n';
      const comment = parse(source).ast.comments[0];
      const directive = parseDirective(comment, { directiveNamespaces: ['custom'] });

      expect(directive).toMatchObject({
        namespace: 'custom',
        invocation: { command: 'ignore', arguments: [{ value: '桜🌸' }, { value: 'last' }] },
      });
      expect(
        directive?.invocation?.arguments.map((argument) =>
          source.slice(argument.range.start.offset, argument.range.end.offset),
        ),
      ).toEqual(['桜🌸', 'last']);
      expect(directive?.invocation?.arguments[0].range.start.line).toBe(1);
    });

    test('引数を持たない名前空間だけのディレクティブを保持する', () => {
      const comment = parse('# zls:  \n').ast.comments[0];

      expect(parseDirective(comment)).toMatchObject({
        namespace: 'zls',
        invocation: null,
      });
    });
  });
});

describe('findDirectiveNamespace', () => {
  describe('ディレクティブの名前空間だけを判定する場合', () => {
    test('設定された名前空間を使用し、既定の名前空間を混在させない', () => {
      const options = { directiveNamespaces: ['custom'] };

      expect(findDirectiveNamespace('custom: ignore', options)).toBe('custom');
      expect(findDirectiveNamespace('zls: ignore', options)).toBeNull();
    });
  });
});
