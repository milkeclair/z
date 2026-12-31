import { describe, expect, test } from 'vitest';
import { parse, partsRaw, simpleCommandFromItem, sublistFromItem, tokensInRange } from './helper';

describe('Parser.parse', () => {
  describe('置換の本体を構築する場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('単語に変数参照を含む場合', () => {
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
      expect(word.parts[0].range).toEqual({
        start: { offset: 5, line: 0, character: 5 },
        end: { offset: 13, line: 0, character: 13 },
      });
      expect(word.parts[1].range).toEqual({
        start: { offset: 13, line: 0, character: 13 },
        end: { offset: 19, line: 0, character: 19 },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('代入を名前と値に分ける場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('単語から元の字句を求める場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('展開が複数の字句にまたがる場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('ドル記号を引用する場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('位置パラメータと特殊パラメータを読む場合', () => {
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

      const args = command.syntax.arguments;

      expect(args).toMatchObject([{ raw: 'args=($@)' }, { raw: 'pids=($!)' }]);
      expect(partsRaw(args[0].parts)).toBe('args=($@)');
      expect(partsRaw(args[1].parts)).toBe('pids=($!)');
    });
  });
});

describe('Parser.parse', () => {
  describe('配列の範囲を確定する場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('配列と添字の構文を保持する場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('コマンド名の前に代入がある場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('添字付きの代入を読む場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('配列にコメントを含む場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('パラメータ展開が入れ子になる場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('パラメータ展開にハッシュ記号を含む場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('パラメータ展開の後ろに論理演算子がある場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('コマンド置換が入れ子になる場合', () => {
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
