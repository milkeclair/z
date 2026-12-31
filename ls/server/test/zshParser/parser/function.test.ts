import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

describe('Parser.parse', () => {
  describe('sh互換の関数宣言を読む場合', () => {
    test('sh互換の関数定義はFunctionDefinitionNodeになる', () => {
      const command = listItem(parse('foo() { echo hi }\n').ast.syntax.body.items[0]).command;

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          header: {
            form: 'shCompatible',
            names: [
              {
                raw: 'foo',
              },
            ],
            parentheses: {
              open: {
                start: {
                  offset: 3,
                },
                end: {
                  offset: 4,
                },
              },
              close: {
                start: {
                  offset: 4,
                },
                end: {
                  offset: 5,
                },
              },
            },
          },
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
                          commandName: {
                            value: 'echo',
                          },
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
      expect(command).not.toHaveProperty('syntax.header.options');
    });
  });
});

describe('Parser.parse', () => {
  describe('function形式のオプションと関数名を読む場合', () => {
    test('function形式はoptionと複数nameを保持する', () => {
      const command = listItem(
        parse('function -T foo bar () { echo hi }\n').ast.syntax.body.items[0],
      ).command;

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          header: {
            form: 'functionKeyword',
            options: [
              {
                name: '-T',
              },
            ],
            names: [
              {
                raw: 'foo',
              },
              {
                raw: 'bar',
              },
            ],
          },
        },
      });
    });

    test('function形式の連続するオプションと名前をそれぞれ入力順に保持する', () => {
      const command = listItem(
        parse('function -T -T first second third () { : }\n').ast.syntax.body.items[0],
      ).command;

      expect(command).toMatchObject({
        syntax: {
          header: {
            options: [{ name: '-T' }, { name: '-T' }],
            names: [{ raw: 'first' }, { raw: 'second' }, { raw: 'third' }],
          },
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('引用されたfunctionをコマンド名として読む場合', () => {
    test('引用されたfunctionは関数定義の開始として扱わない', () => {
      const result = parse("'function' foo\n");

      expect(result.diagnostics).toEqual([]);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: "'function'" } },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('function形式の括弧が省略または未終端の場合', () => {
    test('functionキーワード形式では括弧がなくてもヘッダーを保持する', () => {
      const result = parse('function foo { : }\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          header: {
            form: 'functionKeyword',
            names: [{ raw: 'foo' }],
            options: [],
            parentheses: null,
          },
        },
      });
      expect(result.diagnostics).toEqual([]);
    });

    test('閉じ括弧が欠けている場合は開き括弧の位置と診断を保持する', () => {
      const result = parse('function foo ( { : }\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;
      const opening = 13;

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        syntax: { header: { parentheses: { open: { start: { offset: opening } }, close: null } } },
      });
      expect(result.diagnostics).toEqual(
        expect.arrayContaining([expect.objectContaining({ kind: 'missingClosingParen' })]),
      );
    });
  });
});
