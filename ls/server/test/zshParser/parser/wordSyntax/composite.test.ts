import { describe, expect, test } from 'vitest';
import { listItem } from '../../../support/listItem';
import { parseSource } from '../../../support/parseSource';
import { wordSpelling } from '../../../support/wordSpelling';

describe('Parser.parse', () => {
  describe('配列の範囲を確定する場合', () => {
    test('配列代入は括弧内を含めてassignとして読む', () => {
      const result = parseSource('local arr=($REPLY) empty=() name+=(a b)\n', 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.semantic).toMatchObject({
        role: 'declaration',
        declaration: {
          assignments: [
            {
              target: { name: { value: 'arr' } },
              operator: '=',
              value: {
                value: {
                  raw: '($REPLY)',
                },
              },
            },
            {
              target: { name: { value: 'empty' } },
              operator: '=',
              value: {
                value: {
                  raw: '()',
                },
              },
            },
            {
              target: { name: { value: 'name' } },
              operator: '+=',
              value: {
                value: {
                  raw: '(a b)',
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
  describe('コマンド名の前に代入がある場合', () => {
    test('prefixの配列代入はcommandNameの前に保持する', () => {
      const result = parseSource('args=($@) echo ok\n', 'test.zsh');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.prefixAssignments).toMatchObject([
        {
          target: { name: { value: 'args' } },
          value: {
            value: {
              raw: '($@)',
            },
          },
        },
      ]);
      expect(command.syntax.commandName?.value).toBe('echo');
    });
  });
});

describe('Parser.parse', () => {
  describe('配列にコメントを含む場合', () => {
    test('配列代入内のcommentはsource textとしてrawに保持する', () => {
      const result = parseSource(
        'local order=(\n  var # var are used in fn\n  fn\n)\n',
        'test.zsh',
      );
      const command = listItem(result.ast.syntax.body.items[0]).simple;
      const assignment =
        command.semantic.role === 'declaration'
          ? command.semantic.declaration.assignments[0]
          : null;

      expect(result.ast.comments).toMatchObject([{ text: '# var are used in fn' }]);
      expect(command.syntax.arguments[0].raw).toBe('order=(\n  var # var are used in fn\n  fn\n)');
      expect(wordSpelling(command.syntax.arguments[0].parts)).toBe(
        'order=(\n  var # var are used in fn\n  fn\n)',
      );
      expect(assignment?.value?.value.raw).toBe('(\n  var # var are used in fn\n  fn\n)');
      expect(wordSpelling(assignment?.value?.value.parts ?? [])).toBe(
        '(\n  var # var are used in fn\n  fn\n)',
      );
    });
  });
});

describe('Parser.parse', () => {
  describe('単語内の括弧を解析する場合', () => {
    test('配列内の予約語をコマンドとして扱わない', () => {
      const source = 'items=(case x in)';

      expect(parseSource(source, 'test.zsh').diagnostics).toEqual([]);
    });

    test('配列内コメントの閉じ括弧を無視する', () => {
      const source = 'items=(one # ) comment\n two)';

      expect(parseSource(source, 'test.zsh').diagnostics).toEqual([]);
    });

    test('forの単語列にglob修飾子を保持する', () => {
      const source = 'for file in *(#qN); do print "$file"; done';

      expect(parseSource(source, 'test.zsh').diagnostics).toEqual([]);
    });

    test('条件式内のglobフラグを保持する', () => {
      const source = '[[ ABC == (#i)abc ]]';

      expect(parseSource(source, 'test.zsh').diagnostics).toEqual([]);
    });
  });
});

describe('Parser.parse', () => {
  describe('配列内のコメントを解析する場合', () => {
    test('comment内の展開や引用符をwordの構造へ混ぜない', () => {
      const source = "items=(one # '$fake\n $real)\n";
      const result = parseSource(source, 'test.zsh');

      expect(result.diagnostics).toEqual([]);
      const assignment = listItem(result.ast.syntax.body.items[0]).simple.syntax.prefixAssignments;
      expect(assignment).toMatchObject([
        {
          target: { name: { value: 'items' } },
          value: {
            value: {
              parts: [
                { kind: 'stringLiteral', value: "(one # '$fake\n " },
                { kind: 'variableReference', name: { value: 'real' } },
                { kind: 'stringLiteral', value: ')' },
              ],
            },
          },
        },
      ]);
      expect(result.ast.comments).toMatchObject([{ text: "# '$fake" }]);
    });
  });
});
