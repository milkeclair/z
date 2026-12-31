import { describe, expect, test } from 'vitest';
import { listItem } from '../../../../support/listItem';
import { parseSource } from '../../../../support/parseSource';

describe('Parser.parse', () => {
  describe('関数本体を読む場合', () => {
    test('関数定義のbodyはcommandも持てる', () => {
      const command = listItem(
        parseSource('foo() echo hi\n', 'test.zsh').ast.syntax.body.items[0],
      ).command;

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
      const result = parseSource('foo() {\n  values=()\n}\n', 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).command;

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
      const result = parseSource('foo()\n', 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).command;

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
