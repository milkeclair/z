import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

const TestSourceFile = 'test.zsh';

describe('Parser.parse', () => {
  describe('ファイルとlistItemを構成する場合', () => {
    test('空文字列はeofだけを持つfileを返す', () => {
      const result = parse('');

      expect(result.diagnostics).toEqual([]);
      expect(result.ast).toMatchObject({
        kind: 'file',
        path: TestSourceFile,
        syntax: {
          body: {
            kind: 'list',
            items: [],
          },
          eof: {
            kind: 'eof',
          },
        },
      });
      expect(result.tokens).toMatchObject([{ kind: 'eof' }]);
    });

    test('改行で区切られたcommandをlistItemとして読む', () => {
      const result = parse('source somefile\nlocal somevar=$other\n');

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(result.ast.syntax.body.items).toMatchObject([
        { terminator: { type: 'newline' } },
        { terminator: { type: 'newline' } },
      ]);
      expect(listItem(result.ast.syntax.body.items[0]).simple.syntax.commandName?.value).toBe(
        'source',
      );
      expect(listItem(result.ast.syntax.body.items[1]).simple.syntax.commandName?.value).toBe(
        'local',
      );
    });
  });
});

describe('Parser.parse', () => {
  describe('groupとsubshellを識別する場合', () => {
    test('groupとsubshellはcommandとして読む', () => {
      const result = parse('{ echo a }\n(echo b)\n');

      expect(result.diagnostics).toEqual([]);
      expect(listItem(result.ast.syntax.body.items[0]).command.kind).toBe('groupCommand');
      expect(listItem(result.ast.syntax.body.items[1]).command.kind).toBe('subshellCommand');
    });
  });
});

describe('Parser.parse', () => {
  describe('groupの付随構文を解析する場合', () => {
    test('group後のredirectは同じgroupCommandに保持する', () => {
      const result = parse('{ echo a } > out\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'groupCommand',
        outerSyntax: {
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

    test('groupのalways句は同じcommandに保持する', () => {
      const result = parse('{ echo try } always { echo always }\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'groupCommand',
        always: {
          kind: 'alwaysClause',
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
    });
  });
});

describe('Parser.parse', () => {
  describe('subshellのredirectを解析する場合', () => {
    test('subshell後のredirectは同じsubshellCommandに保持する', () => {
      const result = parse('(echo b) < in\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'subshellCommand',
        outerSyntax: {
          postBodyRedirects: [
            {
              operator: '<',
              target: {
                raw: 'in',
              },
            },
          ],
        },
      });
    });

    test('subshell後のfd付きredirectは同じsubshellCommandに保持する', () => {
      const result = parse('(echo b) >/dev/null 2>&1\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'subshellCommand',
        outerSyntax: {
          postBodyRedirects: [
            {
              operator: '>',
              target: {
                raw: '/dev/null',
              },
            },
            {
              operator: '2>&',
              target: {
                raw: '1',
              },
            },
          ],
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('グループの終端を読む場合', () => {
    test('logicalOperator直後の閉じbraceはgroupの終端として残す', () => {
      const result = parse('{ foo && }\n');
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toMatchObject([{ kind: 'unknownCommand' }]);
      expect(command).toMatchObject({
        kind: 'groupCommand',
        outerSyntax: { braces: { close: { start: { offset: 9 } } } },
      });
    });
  });
});
