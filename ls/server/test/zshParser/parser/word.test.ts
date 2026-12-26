import { describe, expect, test } from 'vitest';
import type { WordPartNode } from '../../../src/zshParser/ast';
import { parse, simpleCommandFromItem, sublistFromItem, tokensInRange } from './helper';

function partsRaw(parts: readonly WordPartNode[]): string {
  return parts.map(partRaw).join('');
}

function partRaw(part: WordPartNode): string {
  if (part.kind === 'stringLiteral') {
    return part.value;
  } else if (part.kind === 'variableReference') {
    return `${part.sigil}${part.name.value}`;
  } else {
    return part.raw;
  }
}

/** 元文書の座標から単語の断片を復元し、ASTのrawとは独立して検証する。 */
function partsSource(source: string, parts: readonly WordPartNode[]): string {
  return parts.map((part) => source.slice(part.range.start.offset, part.range.end.offset)).join('');
}

function variableReferenceNames(parts: readonly WordPartNode[]): readonly string[] {
  return parts.flatMap((part) => (part.kind === 'variableReference' ? [part.name.value] : []));
}

describe('Parser.parse', () => {
  describe('単語を解析する場合', () => {
    test('Parserの単語解析で置換の本体を構築する', () => {
      const result = parse('print =(print first)=(print second)');
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe('=(print first)=(print second)');
      expect(argument.parts).toMatchObject([
        {
          kind: 'processSubstitution',
          raw: '=(print first)',
          body: { items: [expect.any(Object)] },
        },
        {
          kind: 'processSubstitution',
          raw: '=(print second)',
          body: { items: [expect.any(Object)] },
        },
      ]);
      const [first, second] = argument.parts;

      if (first.kind !== 'processSubstitution' || second.kind !== 'processSubstitution') {
        throw new Error('process substitutions required');
      }

      expect(simpleCommandFromItem(first.body?.items[0]).syntax.arguments).toMatchObject([
        { raw: 'first' },
      ]);
      expect(simpleCommandFromItem(second.body?.items[0]).syntax.arguments).toMatchObject([
        { raw: 'second' },
      ]);
    });

    test('引用なしの単語は引用方法noneで表現する', () => {
      const command = simpleCommandFromItem(parse('echo plain').ast.syntax.body.items[0]);
      const word = command.syntax.arguments[0];

      expect(word.quoteKind).toBe('none');
      expect(word).not.toHaveProperty('quoted');
    });

    test('異なる引用方法を含む単語はmixedで表現する', () => {
      const command = simpleCommandFromItem(parse('echo \'one\'"two"').ast.syntax.body.items[0]);
      const word = command.syntax.arguments[0];

      expect(word.quoteKind).toBe('mixed');
      expect(word).not.toHaveProperty('quoted');
    });

    test('wordは変数参照をpartとして持つ', () => {
      const command = simpleCommandFromItem(
        parse('echo somevar=$other\n').ast.syntax.body.items[0],
      );
      const word = command.syntax.arguments[0];

      expect(word).toMatchObject({
        kind: 'word',
        raw: 'somevar=$other',
        parts: [
          {
            kind: 'stringLiteral',
            value: 'somevar=',
          },
          {
            kind: 'variableReference',
            name: {
              value: 'other',
            },
          },
        ],
      });
      expect(word?.parts.map((part) => part.range)).toEqual([
        {
          start: { offset: 5, line: 0, character: 5 },
          end: { offset: 13, line: 0, character: 13 },
        },
        {
          start: { offset: 13, line: 0, character: 13 },
          end: { offset: 19, line: 0, character: 19 },
        },
      ]);
    });

    test('assignは同じword tokenからnameとvalueを分解する', () => {
      const command = simpleCommandFromItem(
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

    test('nodeのrangeから元のword tokenを逆引きできる', () => {
      const result = parse('local somevar=$other\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      if (command.semantic.role !== 'declaration') {
        throw new Error('declarationではありません');
      }

      const assignment = command.semantic.declaration.assignments[0];

      if (!assignment.value) {
        throw new Error('assignment value required');
      }

      const originalToken = result.tokens[2];
      const nameTokens = tokensInRange(result.tokens, assignment.target.name.range);
      const valueTokens = tokensInRange(result.tokens, assignment.value.range);

      expect(originalToken.value).toBe('somevar=$other');
      expect(nameTokens).toHaveLength(1);
      expect(nameTokens[0]).toBe(originalToken);
      expect(valueTokens).toHaveLength(1);
      expect(valueTokens[0]).toBe(originalToken);
    });

    test('複数tokenの展開構文を1つのwordとして読む', () => {
      const command = simpleCommandFromItem(
        parse(`echo \${foo} $(bar) $((1+2)) a\${foo}b\n`).ast.syntax.body.items[0],
      );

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

    test('single quoteとbackslashでquotedされた$は変数参照にしない', () => {
      const command = simpleCommandFromItem(
        parse('echo \'$foo\' \\$bar "$baz"\n').ast.syntax.body.items[0],
      );

      expect(command.syntax.arguments).toMatchObject([
        {
          raw: "'$foo'",
          parts: [{ kind: 'stringLiteral' }],
        },
        {
          raw: '\\$bar',
          parts: [{ kind: 'stringLiteral' }],
        },
        {
          raw: '"$baz"',
          parts: [
            { kind: 'stringLiteral' },
            { kind: 'variableReference' },
            { kind: 'stringLiteral' },
          ],
        },
      ]);
    });

    test('位置パラメータと特殊パラメータは展開partとして読む', () => {
      const command = simpleCommandFromItem(
        parse('echo function_name=$1 "$@" $? $! $$ $# $#args\n').ast.syntax.body.items[0],
      );

      expect(command.syntax.arguments).toMatchObject([
        {
          raw: 'function_name=$1',
          parts: [{ kind: 'stringLiteral' }, { kind: 'parameterExpansion' }],
        },
        {
          raw: '"$@"',
          parts: [
            { kind: 'stringLiteral' },
            { kind: 'parameterExpansion' },
            { kind: 'stringLiteral' },
          ],
        },
        {
          raw: '$?',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$!',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$$',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$#',
          parts: [{ kind: 'parameterExpansion' }],
        },
        {
          raw: '$#args',
          parts: [{ kind: 'parameterExpansion' }],
        },
      ]);
    });

    test('配列内の位置パラメータと特殊パラメータもraw全体を表す', () => {
      const command = simpleCommandFromItem(
        parse('local args=($@) pids=($!)\n').ast.syntax.body.items[0],
      );

      expect(
        command.syntax.arguments.map((argument) => ({
          raw: argument.raw,
          partsRaw: partsRaw(argument.parts),
        })),
      ).toEqual([
        {
          raw: 'args=($@)',
          partsRaw: 'args=($@)',
        },
        {
          raw: 'pids=($!)',
          partsRaw: 'pids=($!)',
        },
      ]);
    });

    test('配列代入は括弧内を含めてassignとして読む', () => {
      const result = parse('local arr=($REPLY) empty=() name+=(a b)\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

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

    test('配列代入のword partsは括弧と区切り空白を含めてraw全体を表す', () => {
      const result = parse(`local words=( \${=str} ) result=($log $failed $compact)\n`);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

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
      const command = simpleCommandFromItem(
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

    test('prefixの配列代入はcommandNameの前に保持する', () => {
      const result = parse('args=($@) echo ok\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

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

    test('添字付き代入はprefixAssignmentとして読む', () => {
      const result = parse(
        'hash[name]="John"\nz_completion_docs[z.example]=$\'docs\' # zls: ignore\n',
      );
      const first = simpleCommandFromItem(result.ast.syntax.body.items[0]);
      const second = simpleCommandFromItem(result.ast.syntax.body.items[1]);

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

    test('fd付きredirectはargumentにしない', () => {
      const command = simpleCommandFromItem(parse('echo ok 2>&1\n').ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([{ raw: 'ok' }]);
      expect(command.syntax.redirects).toMatchObject([
        {
          operator: '2>&',
          target: {
            raw: '1',
          },
        },
      ]);
    });

    test('配列代入内のcommentはsource textとしてrawに保持する', () => {
      const result = parse('local order=(\n  var # var are used in fn\n  fn\n)\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);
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

    test('ネストしたparameter expansionは1つのwordとして読む', () => {
      const result = parse(`export z_root=\${Z_ROOT:-\${\${(%):-%N}:A:h}}\n`);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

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

    test('parameter expansion内の#はcommentにせずwordとして読む', () => {
      const result = parse(`local line_count=\${#lines[@]}\nstr=\${str##[[:space:]]##}\n`);
      const firstCommand = simpleCommandFromItem(result.ast.syntax.body.items[0]);
      const secondCommand = simpleCommandFromItem(result.ast.syntax.body.items[1]);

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

    test('parameter expansion内の#は後続のlogical operatorを飲み込まない', () => {
      const result = parse(`z.int.is.zero \${#function_names[@]} && return 1\n`);
      const sublist = sublistFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(sublist.rest).toHaveLength(1);
      expect(simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments).toMatchObject(
        [
          {
            raw: `\${#function_names[@]}`,
            parts: [
              {
                kind: 'parameterExpansion',
                raw: `\${#function_names[@]}`,
              },
            ],
          },
        ],
      );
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

    test('ネストしたcommand substitutionは1つのwordとして読む', () => {
      const result = parse('z.t.expect.reply $(dirname $(pwd))\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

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

    test('単引用部分の変数を除外して二重引用部分だけを読む', () => {
      const word = `pre'$a'"$b"`;
      const names = ['b'];

      const source = `echo ${word}\n`;
      const result = parse(source);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe(word);
      expect(variableReferenceNames(argument.parts)).toEqual(names);
      expect(partsRaw(argument.parts)).toBe(word);
      expect(partsSource(source, argument.parts)).toBe(word);
    });

    test('エスケープされたドル記号を変数参照にしない', () => {
      const word = String.raw`"a\$literal $real"`;
      const names = ['real'];

      const source = `echo ${word}\n`;
      const result = parse(source);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe(word);
      expect(variableReferenceNames(argument.parts)).toEqual(names);
      expect(partsRaw(argument.parts)).toBe(word);
      expect(partsSource(source, argument.parts)).toBe(word);
    });

    test('空白エスケープ後の変数参照を読む', () => {
      const word = String.raw`a\ b$var`;
      const names = ['var'];

      const source = `echo ${word}\n`;
      const result = parse(source);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe(word);
      expect(variableReferenceNames(argument.parts)).toEqual(names);
      expect(partsRaw(argument.parts)).toBe(word);
      expect(partsSource(source, argument.parts)).toBe(word);
    });

    test('二重引用符のエスケープ後も変数を読む', () => {
      const word = String.raw`"a\"$real"`;
      const names = ['real'];

      const source = `echo ${word}\n`;
      const result = parse(source);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe(word);
      expect(variableReferenceNames(argument.parts)).toEqual(names);
      expect(partsRaw(argument.parts)).toBe(word);
      expect(partsSource(source, argument.parts)).toBe(word);
    });

    test('バックスラッシュのエスケープ後も変数を読む', () => {
      const word = String.raw`"\\$real"`;
      const names = ['real'];

      const source = `echo ${word}\n`;
      const result = parse(source);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe(word);
      expect(variableReferenceNames(argument.parts)).toEqual(names);
      expect(partsRaw(argument.parts)).toBe(word);
      expect(partsSource(source, argument.parts)).toBe(word);
    });

    test('通常文字へのバックスラッシュの後も変数を読む', () => {
      const word = String.raw`"\q$real"`;
      const names = ['real'];

      const source = `echo ${word}\n`;
      const result = parse(source);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe(word);
      expect(variableReferenceNames(argument.parts)).toEqual(names);
      expect(partsRaw(argument.parts)).toBe(word);
      expect(partsSource(source, argument.parts)).toBe(word);
    });

    test('ANSI引用部分を除外して後続の変数を読む', () => {
      const word = String.raw`$'it\'s $literal'"$real"`;
      const names = ['real'];

      const source = `echo ${word}\n`;
      const result = parse(source);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe(word);
      expect(variableReferenceNames(argument.parts)).toEqual(names);
      expect(partsRaw(argument.parts)).toBe(word);
      expect(partsSource(source, argument.parts)).toBe(word);
    });
  });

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

  describe('配列内のコメントを解析する場合', () => {
    test('comment内の展開や引用符をwordの構造へ混ぜない', () => {
      const source = "items=(one # '$fake\n $real)\n";
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const assignment = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax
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
