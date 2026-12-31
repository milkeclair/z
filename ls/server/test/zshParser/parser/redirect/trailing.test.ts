import { describe, expect, test } from 'vitest';
import { commandFromItem, parse } from '../helper';

describe('Parser.parse', () => {
  describe('複合コマンドの後ろにリダイレクトがある場合', () => {
    test('while後のredirectは同じ複合構文ASTに保持する', () => {
      const result = parse('while read line; do echo $line; done <<< "$names"\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'whileCommand',
        outerSyntax: {
          raw: 'while read line; do echo $line; done <<< "$names"',
          postBodyRedirects: [
            {
              operator: '<<<',
              target: {
                raw: '"$names"',
              },
            },
          ],
        },
      });
      expect(result.ast.syntax.body.items[0]?.terminator?.type).toBe('newline');
    });

    test('改行後のredirectは複合構文ASTに入れない', () => {
      const result = parse('while read line; do echo $line; done\n<<< "$names"\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(command).toMatchObject({
        kind: 'whileCommand',
        outerSyntax: { postBodyRedirects: [] },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('関数の後置リダイレクトを読む場合', () => {
    test('関数定義後のredirectはpostBodyRedirectsに入る', () => {
      const command = commandFromItem(parse('foo() { echo hi } > out\n').ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          postBodyRedirects: [
            {
              operator: '>',
              target: {
                raw: 'out',
              },
            },
          ],
        },
      });
    });

    test('関数本体のsubshellの後続redirectは外側の関数が所有する', () => {
      const command = commandFromItem(parse('f() ( : ) > out\n').ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        syntax: {
          body: { kind: 'subshellCommand', outerSyntax: { postBodyRedirects: [] } },
          postBodyRedirects: [{ operator: '>', target: { raw: 'out' } }],
        },
      });
    });

    test('関数本体のalways節も外側の関数に後続redirectを残す', () => {
      const command = commandFromItem(
        parse('f() { : } always { : } > out\n').ast.syntax.body.items[0],
      );

      expect(command).toMatchObject({
        syntax: {
          body: {
            kind: 'groupCommand',
            outerSyntax: { postBodyRedirects: [] },
            always: { body: { kind: 'groupCommand', outerSyntax: { postBodyRedirects: [] } } },
          },
          postBodyRedirects: [{ operator: '>', target: { raw: 'out' } }],
        },
      });
    });

    test('改行後のredirectは関数定義のpostBodyRedirectsに入れない', () => {
      const result = parse('foo() { echo hi }\n> out\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          postBodyRedirects: [],
        },
      });
      expect(result.ast.syntax.body.items).toHaveLength(2);
    });
  });
});
