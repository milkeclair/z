import { describe, expect, test } from 'vitest';
import { parse, partsRaw, requireSimpleCommand } from '../helper';

describe('Parser.parse', () => {
  describe('配列の範囲を確定する場合', () => {
    test('配列代入は括弧内を含めてassignとして読む', () => {
      const result = parse('local arr=($REPLY) empty=() name+=(a b)\n');
      const command = requireSimpleCommand(result.ast.syntax.body.items[0]);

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
      const result = parse('args=($@) echo ok\n');
      const command = requireSimpleCommand(result.ast.syntax.body.items[0]);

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
      const result = parse('local order=(\n  var # var are used in fn\n  fn\n)\n');
      const command = requireSimpleCommand(result.ast.syntax.body.items[0]);
      const assignment =
        command.semantic.role === 'declaration'
          ? command.semantic.declaration.assignments[0]
          : null;

      expect(result.ast.comments).toMatchObject([{ text: '# var are used in fn' }]);
      expect(command.syntax.arguments[0].raw).toBe('order=(\n  var # var are used in fn\n  fn\n)');
      expect(partsRaw(command.syntax.arguments[0].parts)).toBe(
        'order=(\n  var # var are used in fn\n  fn\n)',
      );
      expect(assignment?.value?.value.raw).toBe('(\n  var # var are used in fn\n  fn\n)');
      expect(partsRaw(assignment?.value?.value.parts ?? [])).toBe(
        '(\n  var # var are used in fn\n  fn\n)',
      );
    });
  });
});

describe('Parser.parse', () => {
  describe('単語内の括弧を解析する場合', () => {
    test('配列内の予約語をコマンドとして扱わない', () => {
      const source = 'items=(case x in)';

      expect(parse(source).diagnostics).toEqual([]);
    });

    test('配列内コメントの閉じ括弧を無視する', () => {
      const source = 'items=(one # ) comment\n two)';

      expect(parse(source).diagnostics).toEqual([]);
    });

    test('forの単語列にglob修飾子を保持する', () => {
      const source = 'for file in *(#qN); do print "$file"; done';

      expect(parse(source).diagnostics).toEqual([]);
    });

    test('条件式内のglobフラグを保持する', () => {
      const source = '[[ ABC == (#i)abc ]]';

      expect(parse(source).diagnostics).toEqual([]);
    });
  });
});

describe('Parser.parse', () => {
  describe('配列内のコメントを解析する場合', () => {
    test('comment内の展開や引用符をwordの構造へ混ぜない', () => {
      const source = "items=(one # '$fake\n $real)\n";
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const assignment = requireSimpleCommand(result.ast.syntax.body.items[0]).syntax
        .prefixAssignments;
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
