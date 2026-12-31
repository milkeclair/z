import { describe, expect, test } from 'vitest';
import { commandFromItem, parse, partsRaw, requireSimpleCommand } from '../helper';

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
  describe('代入を名前と値に分ける場合', () => {
    test('assignは同じword tokenからnameとvalueを分解する', () => {
      const command = requireSimpleCommand(
        parse('local somevar=$other\n').ast.syntax.body.items[0],
      );

      expect(command.semantic).toMatchObject({
        role: 'declaration',
        declaration: {
          assignments: [
            {
              target: {
                name: {
                  value: 'somevar',
                  range: {
                    start: { offset: 6, line: 0, character: 6 },
                    end: { offset: 13, line: 0, character: 13 },
                  },
                },
                subscript: null,
              },
              value: {
                range: {
                  start: { offset: 14, line: 0, character: 14 },
                  end: { offset: 20, line: 0, character: 20 },
                },
                value: {
                  raw: '$other',
                  parts: [
                    {
                      kind: 'variableReference',
                      name: {
                        value: 'other',
                      },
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
  describe('配列と添字の構文を保持する場合', () => {
    test('配列代入のword partsは括弧と区切り空白を含めてraw全体を表す', () => {
      const result = parse(`local words=( \${=str} ) result=($log $failed $compact)\n`);
      const command = requireSimpleCommand(result.ast.syntax.body.items[0]);

      if (command.semantic.role !== 'declaration') {
        throw new Error('declarationではありません');
      }

      const [words, resultAssignment] = command.semantic.declaration.assignments;

      expect(command.syntax.arguments[0].raw).toBe(`words=( \${=str} )`);
      expect(partsRaw(command.syntax.arguments[0].parts)).toBe(`words=( \${=str} )`);
      expect(command.syntax.arguments[1].raw).toBe('result=($log $failed $compact)');
      expect(partsRaw(command.syntax.arguments[1].parts)).toBe('result=($log $failed $compact)');
      expect(words.value?.value.raw).toBe(`( \${=str} )`);
      expect(partsRaw(words.value?.value.parts ?? [])).toBe(`( \${=str} )`);
      expect(resultAssignment.value?.value.raw).toBe('($log $failed $compact)');
      expect(partsRaw(resultAssignment.value?.value.parts ?? [])).toBe('($log $failed $compact)');
    });

    test('代入の添字と値は元の単語で確定した展開ノードを共有する', () => {
      const command = requireSimpleCommand(
        parse('local hash[$key]=$value').ast.syntax.body.items[0],
      );

      if (command.semantic.role !== 'declaration') {
        throw new Error('declarationではありません');
      }

      const [assignment] = command.semantic.declaration.assignments;
      const [argument] = command.syntax.arguments;
      const [, key, , value] = argument.parts;

      expect(key).toMatchObject({ kind: 'variableReference', name: { value: 'key' } });
      expect(value).toMatchObject({ kind: 'variableReference', name: { value: 'value' } });
      expect(assignment.target.subscript?.parts[0]).toBe(key);
      expect(assignment.value?.value.parts[0]).toBe(value);
    });
  });
});

describe('Parser.parse', () => {
  describe('添字付きの代入を読む場合', () => {
    test('添字付き代入はprefixAssignmentとして読む', () => {
      const result = parse(
        'hash[name]="John"\nz_completion_docs[z.example]=$\'docs\' # zls: ignore\n',
      );
      const first = requireSimpleCommand(result.ast.syntax.body.items[0]);
      const second = requireSimpleCommand(result.ast.syntax.body.items[1]);

      expect(result.diagnostics).toEqual([]);
      expect(first.syntax.commandName).toBeNull();
      expect(first.syntax.prefixAssignments).toMatchObject([
        {
          target: { name: { value: 'hash' }, subscript: { raw: 'name' } },
          operator: '=',
          value: {
            value: {
              raw: '"John"',
            },
          },
        },
      ]);
      expect(second.syntax.commandName).toBeNull();
      expect(second.syntax.prefixAssignments).toMatchObject([
        {
          target: { name: { value: 'z_completion_docs' }, subscript: { raw: 'z.example' } },
          operator: '=',
          value: {
            value: {
              raw: "$'docs'",
            },
          },
        },
      ]);
    });
  });
});
