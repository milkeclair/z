import { describe, expect, test } from 'vitest';
import { listItem } from '../../../../support/listItem';
import { parseSource } from '../../../../support/parseSource';

describe('Parser.parse', () => {
  describe('展開が複数の字句にまたがる場合', () => {
    test('複数tokenの展開構文を1つのwordとして読む', () => {
      const command = listItem(
        parseSource(`echo \${foo} $(bar) $((1+2)) a\${foo}b\n`, 'test.zsh').ast.syntax.body
          .items[0],
      ).simple;

      expect(command.syntax.arguments).toMatchObject([
        {
          raw: `\${foo}`,
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$(bar)',
          parts: [{ kind: 'commandSubstitution' }],
        },
        {
          raw: '$((1+2))',
          parts: [{ kind: 'arithmeticExpansion' }],
        },
        {
          raw: `a\${foo}b`,
          parts: [
            { kind: 'stringLiteral' },
            { kind: 'parameterExpansion' },
            { kind: 'stringLiteral' },
          ],
        },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('パラメータ展開が入れ子になる場合', () => {
    test('ネストしたparameter expansionは1つのwordとして読む', () => {
      const result = parseSource(`export z_root=\${Z_ROOT:-\${\${(%):-%N}:A:h}}\n`, 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.semantic).toMatchObject({
        role: 'declaration',
        declaration: {
          assignments: [
            {
              target: { name: { value: 'z_root' } },
              value: {
                value: {
                  raw: `\${Z_ROOT:-\${\${(%):-%N}:A:h}}`,
                  parts: [
                    {
                      kind: 'parameterExpansion',
                      raw: `\${Z_ROOT:-\${\${(%):-%N}:A:h}}`,
                    },
                  ],
                },
              },
            },
          ],
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('パラメータ展開にハッシュ記号を含む場合', () => {
    test('parameter expansion内の#はcommentにせずwordとして読む', () => {
      const result = parseSource(
        `local line_count=\${#lines[@]}\nstr=\${str##[[:space:]]##}\n`,
        'test.zsh',
      );
      const firstCommand = listItem(result.ast.syntax.body.items[0]).simple;
      const secondCommand = listItem(result.ast.syntax.body.items[1]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(firstCommand.semantic).toMatchObject({
        role: 'declaration',
        declaration: {
          assignments: [
            {
              target: { name: { value: 'line_count' } },
              value: {
                value: {
                  raw: `\${#lines[@]}`,
                },
              },
            },
          ],
        },
      });
      expect(secondCommand.syntax.prefixAssignments).toMatchObject([
        {
          target: { name: { value: 'str' } },
          value: {
            value: {
              raw: `\${str##[[:space:]]##}`,
            },
          },
        },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('パラメータ展開の後ろに論理演算子がある場合', () => {
    test('parameter expansion内の#は後続のlogical operatorを飲み込まない', () => {
      const result = parseSource(`z.int.is.zero \${#function_names[@]} && return 1\n`, 'test.zsh');
      const sublist = listItem(result.ast.syntax.body.items[0]).sublist;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(sublist.rest).toHaveLength(1);
      expect(listItem(result.ast.syntax.body.items[0]).simple.syntax.arguments).toMatchObject([
        {
          raw: `\${#function_names[@]}`,
          parts: [
            {
              kind: 'parameterExpansion',
              raw: `\${#function_names[@]}`,
            },
          ],
        },
      ]);
      expect(sublist.rest[0]?.operator.type).toBe('andIf');
      expect(sublist.rest[0]?.pipeline.first).toMatchObject({
        kind: 'simpleCommand',
        syntax: {
          commandName: {
            value: 'return',
          },
          arguments: [
            {
              raw: '1',
            },
          ],
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('コマンド置換が入れ子になる場合', () => {
    test('ネストしたcommand substitutionは1つのwordとして読む', () => {
      const result = parseSource('z.t.expect.reply $(dirname $(pwd))\n', 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([
        {
          raw: '$(dirname $(pwd))',
          parts: [
            {
              kind: 'commandSubstitution',
              raw: '$(dirname $(pwd))',
            },
          ],
        },
      ]);
    });
  });
});
