import { describe, expect, test } from 'vitest';
import { commandFromItem, parse } from '../helper';

describe('Parser.parse', () => {
  describe('代入の後ろに括弧がある場合', () => {
    test('空配列の代入は関数ヘッダーとして扱わない', () => {
      const command = commandFromItem(parse('name=()').ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        kind: 'simpleCommand',
        syntax: { prefixAssignments: [{ operator: '=', value: { value: { raw: '()' } } }] },
      });
    });

    test('空配列の追加代入も関数ヘッダーとして扱わない', () => {
      const command = commandFromItem(parse('name+=()').ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        kind: 'simpleCommand',
        syntax: { prefixAssignments: [{ operator: '+=', value: { value: { raw: '()' } } }] },
      });
    });

    test('値の末尾が等号の場合は未完成の代入とみなさない', () => {
      const command = commandFromItem(parse('name=value=() { : }').ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: { header: { names: [{ raw: 'name=value=' }] } },
      });
    });
  });
});
