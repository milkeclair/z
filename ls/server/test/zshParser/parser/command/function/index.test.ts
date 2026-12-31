import { describe, expect, test } from 'vitest';
import { commandFromItem, parse } from '../../helper';

describe('Parser.parse', () => {
  describe('関数本体を読む場合', () => {
    test('関数定義のbodyはcommandも持てる', () => {
      const command = commandFromItem(parse('foo() echo hi\n').ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          body: {
            kind: 'simpleCommand',
            syntax: {
              commandName: {
                value: 'echo',
              },
            },
          },
        },
      });
    });

    test('関数body内の空配列代入は関数定義として誤検出しない', () => {
      const result = parse('foo() {\n  values=()\n}\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          body: {
            kind: 'groupCommand',
            body: {
              items: [
                {
                  sublist: {
                    first: {
                      first: {
                        kind: 'simpleCommand',
                        syntax: {
                          prefixAssignments: [
                            {
                              target: { name: { value: 'values' } },
                              value: {
                                value: {
                                  raw: '()',
                                },
                              },
                            },
                          ],
                          commandName: null,
                        },
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('関数本体が欠けている場合', () => {
    test('bodyがない関数定義はdiagnosticsを返す', () => {
      const result = parse('foo()\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          body: {
            kind: 'unknown',
            reason: 'missingFunctionBody',
          },
        },
      });
      expect(result.diagnostics).toMatchObject([
        {
          kind: 'missingFunctionBody',
        },
      ]);
    });
  });
});
