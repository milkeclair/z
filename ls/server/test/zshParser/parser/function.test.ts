import { describe, expect, test } from 'vitest';
import { commandFromItem, parse } from './helper';

describe('Parser.parse', () => {
  describe('sh互換の関数宣言を読む場合', () => {
    test('sh互換の関数定義はFunctionDefinitionNodeになる', () => {
      const command = commandFromItem(parse('foo() { echo hi }\n').ast.syntax.body.items[0]);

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

describe('Parser.parse', () => {
  describe('function形式のオプションと関数名を読む場合', () => {
    test('function形式はoptionと複数nameを保持する', () => {
      const command = commandFromItem(
        parse('function -T foo bar () { echo hi }\n').ast.syntax.body.items[0],
      );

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
      const command = commandFromItem(
        parse('function -T -T first second third () { : }\n').ast.syntax.body.items[0],
      );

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
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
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
      const command = commandFromItem(result.ast.syntax.body.items[0]);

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
      const command = commandFromItem(result.ast.syntax.body.items[0]);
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

describe('Parser.parse', () => {
  describe('関数宣言と同じ行のコメントを扱う場合', () => {
    test('関数定義後のinline commentはfunctionDefinitionのrangeに含めない', () => {
      const source = 'foo() { echo hi } # zls: ignore\n';
      const result = parse(source);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.comments).toMatchObject([{ text: '# zls: ignore' }]);
      expect(command).toMatchObject({
        kind: 'functionDefinition',
        range: {
          end: {
            offset: 'foo() { echo hi }'.length,
          },
        },
        leadingDoc: null,
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('関数直前のドキュメントを関連付ける場合', () => {
    test('関数直前の連続commentはDocBlockとして接続する', () => {
      const command = commandFromItem(
        parse('# one\n# two\nfoo() { echo hi }\n').ast.syntax.body.items[0],
      );

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        leadingDoc: {
          kind: 'docBlock',
          comments: [
            {
              text: '# one',
            },
            {
              text: '# two',
            },
          ],
        },
      });
    });

    test('コマンド末尾のcommentを含めずインデントされた直前の行を順に接続する', () => {
      const source = 'echo hi # independent\n  # first\n  # second\nfoo() { : }\n';
      const result = parse(source);
      const command = commandFromItem(result.ast.syntax.body.items[1]);

      expect(command).toMatchObject({
        leadingDoc: {
          comments: [{ text: '# first' }, { text: '# second' }],
          range: {
            start: { offset: source.indexOf('# first') },
            end: { offset: source.indexOf('# second') + '# second'.length },
          },
        },
      });
    });

    test('空行を挟んだcommentはDocBlockにしない', () => {
      const command = commandFromItem(
        parse('# one\n\nfoo() { echo hi }\n').ast.syntax.body.items[0],
      );

      expect(command).toMatchObject({
        kind: 'functionDefinition',
        leadingDoc: null,
      });
    });
  });
});
