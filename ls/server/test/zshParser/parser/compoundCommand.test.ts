import { describe, expect, test } from 'vitest';
import { commandFromItem, parse, simpleCommandFromItem } from './helper';

const PrintBody = {
  kind: 'list',
  items: [
    {
      sublist: {
        first: {
          first: { kind: 'simpleCommand', syntax: { commandName: { value: 'print' } } },
        },
      },
    },
  ],
};

describe('Parser.parse', () => {
  describe('複合コマンドを解析する場合', () => {
    test('引用した予約語は複合コマンドの開始として扱わない', () => {
      const result = parse("'foreach' item");

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: "'foreach'" } },
      });
    });

    test('複数の反復変数と列挙値を原文順に保持する', () => {
      const result = parse('for first second in alpha beta gamma; do :; done');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'forCommand' || command.header.form !== 'variables') {
        throw new Error('variable for required');
      }

      expect(command.header.variables).toMatchObject([{ raw: 'first' }, { raw: 'second' }]);
      expect(command.header.words).toMatchObject([
        { raw: 'alpha' },
        { raw: 'beta' },
        { raw: 'gamma' },
      ]);
    });

    test('複数のelif条件を出現順に保持する', () => {
      const result = parse(
        'if print first; then :; elif print second; then :; elif print third; then :; fi',
      );
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'ifCommand') {
        throw new Error('if command required');
      }

      const conditionArguments: string[] = [];

      for (const branch of command.branches) {
        expect(branch.condition.items).toHaveLength(1);
        const condition = simpleCommandFromItem(branch.condition.items[0]);
        expect(condition.syntax.commandName?.value).toBe('print');
        conditionArguments.push(condition.syntax.arguments[0].raw);
      }

      expect(conditionArguments).toEqual(['first', 'second', 'third']);
    });

    test('二段の算術括弧をforヘッダの終端と区別する', () => {
      const expression = '((1)+2)';

      const source = `for ((i=${expression}; i<4; i++)); do :; done`;
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'arithmetic') {
        throw new Error('arithmetic for required');
      }

      expect(command.header.arithmetic.raw).toBe(`((i=${expression}; i<4; i++))`);
    });

    test('三段の算術括弧をforヘッダの終端と区別する', () => {
      const expression = '(((1)+2))';

      const source = `for ((i=${expression}; i<4; i++)); do :; done`;
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'arithmetic') {
        throw new Error('arithmetic for required');
      }

      expect(command.header.arithmetic.raw).toBe(`((i=${expression}; i<4; i++))`);
    });

    test('repeatの回数不足を診断する', () => {
      const source = 'repeat ; do :; done';

      const semicolon = source.indexOf(';');

      const result = parse(source);
      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          kind: 'unexpectedToken',
          message: 'Expected repeat count',
          range: {
            start: { offset: semicolon, line: 0, character: semicolon },
            end: { offset: semicolon + 1, line: 0, character: semicolon + 1 },
          },
        }),
      ]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'repeatCommand',
        count: null,
        body: { items: [expect.any(Object)] },
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('done') } } } },
      });
    });

    test('caseの比較対象不足を診断する', () => {
      const source = 'case ; in *) :;; esac';

      const semicolon = source.indexOf(';');

      const result = parse(source);
      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          kind: 'unexpectedToken',
          message: 'Expected case subject',
          range: {
            start: { offset: semicolon, line: 0, character: semicolon },
            end: { offset: semicolon + 1, line: 0, character: semicolon + 1 },
          },
        }),
      ]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'caseCommand',
        subject: null,
        arms: [{ patterns: [{ raw: '*' }], body: { items: [expect.any(Object)] } }],
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('esac') } } } },
      });
    });

    test('caseのパターン不足を診断する', () => {
      const source = 'case x in ) :;; esac';

      expect(parse(source).diagnostics).toContainEqual(
        expect.objectContaining({ kind: 'unexpectedToken' }),
      );
    });

    test('算術forの区切りがない場合を診断する', () => {
      const source = 'for ((i=1)); do :; done';

      expect(parse(source).diagnostics).toContainEqual(
        expect.objectContaining({ kind: 'unexpectedToken' }),
      );
    });

    test('算術forの区切りが一つだけの場合を診断する', () => {
      const source = 'for ((i=1; i<3)); do :; done';

      expect(parse(source).diagnostics).toContainEqual(
        expect.objectContaining({ kind: 'unexpectedToken' }),
      );
    });

    test('算術forの区切りは置換内や括弧内のセミコロンと区別する', () => {
      const source = 'for ((i=$(print 0; print 1); i<3; i++)); do :; done';

      expect(parse(source).diagnostics).toEqual([]);
    });

    test('算術forは通常の括弧を含むヘッダ全体を保持する', () => {
      const source = 'for ((i=(1+(2)); i<4; i++)); do print "$i"; done';
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'arithmetic') {
        throw new Error('arithmetic for required');
      }

      expect(command.header.arithmetic.raw).toBe('((i=(1+(2)); i<4; i++))');
      expect(command.body).toMatchObject(PrintBody);
    });

    test('forの変数不足を診断する', () => {
      const source = 'for ; do :; done';

      expect(parse(source).diagnostics).toContainEqual(
        expect.objectContaining({ kind: 'unexpectedToken' }),
      );
    });

    test('selectの変数不足を診断する', () => {
      const source = 'select ; do :; done';

      expect(parse(source).diagnostics).toContainEqual(
        expect.objectContaining({ kind: 'unexpectedToken' }),
      );
    });

    test('foreachの変数不足を診断する', () => {
      const source = 'foreach (one two)\n:\nend';

      expect(parse(source).diagnostics).toContainEqual(
        expect.objectContaining({ kind: 'unexpectedToken' }),
      );
    });

    test('doという名前のループ変数を保持する', () => {
      const source = 'for do in one; do print "$do"; done';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'variables') {
        throw new Error('variable for command required');
      }

      expect(command.header.variables).toHaveLength(1);
      expect(command.header.words?.length).toBeGreaterThan(0);
    });

    test('inという名前のループ変数を保持する', () => {
      const source = 'for in in one; do print "$in"; done';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'variables') {
        throw new Error('variable for command required');
      }

      expect(command.header.variables).toHaveLength(1);
      expect(command.header.words?.length).toBeGreaterThan(0);
    });

    test('括弧で囲んだ列挙値を保持する', () => {
      const source = 'for item (one two); do print "$item"; done';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'variables') {
        throw new Error('variable for command required');
      }

      expect(command.header.variables).toHaveLength(1);
      expect(command.header.words?.length).toBeGreaterThan(0);
    });

    test('列挙値の指定がないforヘッダを保持する', () => {
      const result = parse('for item; do :; done');
      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'variables') {
        throw new Error('variable for command required');
      }

      expect(command.header.words).toBeNull();
    });

    test('空の列挙値を明示したforヘッダを保持する', () => {
      const result = parse('for item in; do :; done');
      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'forCommand' || command.header.form !== 'variables') {
        throw new Error('variable for command required');
      }

      expect(command.header.words).toEqual([]);
    });

    test('repeatのdo形式が未終端なら構文診断を返す', () => {
      expect(parse('repeat 3 do print x').diagnostics).toMatchObject([
        { kind: 'missingCompoundEnd' },
      ]);
    });

    test('ifの各条件、本体、else、redirectを辿れる', () => {
      const result = parse(
        'if ready; then first() { : }; elif other; then second() { : }; else third() { : }; fi >out',
      );

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'ifCommand') {
        throw new Error('if command required');
      }

      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command.branches).toHaveLength(2);
      expect(command.branches[0].condition.items).toHaveLength(1);
      expect(command.branches[1].condition.items).toHaveLength(1);
      expect(
        simpleCommandFromItem(command.branches[0].condition.items[0]).syntax.commandName?.value,
      ).toBe('ready');
      expect(
        simpleCommandFromItem(command.branches[1].condition.items[0]).syntax.commandName?.value,
      ).toBe('other');
      expect(command.branches[0].body.items).toHaveLength(1);
      expect(command.branches[1].body.items).toHaveLength(1);
      expect(command.elseBody?.items).toHaveLength(1);
      expect(command.outerSyntax.postBodyRedirects[0].target?.raw).toBe('out');

      const first = commandFromItem(command.branches[0].body.items[0]);
      const second = commandFromItem(command.branches[1].body.items[0]);
      const fallback = commandFromItem(command.elseBody?.items[0]);

      expect([first, second, fallback]).toMatchObject([
        { kind: 'functionDefinition', syntax: { header: { names: [{ raw: 'first' }] } } },
        { kind: 'functionDefinition', syntax: { header: { names: [{ raw: 'second' }] } } },
        { kind: 'functionDefinition', syntax: { header: { names: [{ raw: 'third' }] } } },
      ]);
    });

    test('通常forの本体を構造として保持する', () => {
      const source = 'for item in one "two three"; do print "$item"; done';
      const kind = 'forCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        body: PrintBody,
      });
    });

    test('算術forの本体を構造として保持する', () => {
      const source = 'for ((i=0; i<3; i++)); do print "$i"; done';
      const kind = 'forCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        body: PrintBody,
      });
    });

    test('selectの本体を構造として保持する', () => {
      const source = 'select item in one two; do print "$item"; done';
      const kind = 'selectCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        body: PrintBody,
      });
    });

    test('foreachの本体を構造として保持する', () => {
      const source = 'foreach item (one two)\nprint "$item"\nend';
      const kind = 'foreachCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        body: PrintBody,
      });
    });

    test('do形式のrepeat本体を構造として保持する', () => {
      const source = 'repeat 3 do print ok; done';
      const kind = 'repeatCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        count: { raw: '3' },
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('done') } } } },
        body: PrintBody,
      });
    });

    test('単一コマンドのrepeat本体を構造として保持する', () => {
      const source = 'repeat 3 print ok';
      const kind = 'repeatCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        count: { raw: '3' },
        outerSyntax: { keywords: { close: null } },
        body: PrintBody,
      });
    });

    test('グループ形式のrepeat本体を構造として保持する', () => {
      const source = 'repeat 3 { print ok }';
      const kind = 'repeatCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        count: { raw: '3' },
        outerSyntax: { keywords: { close: null } },
        body: {
          kind: 'list',
          items: [
            {
              sublist: {
                first: { first: { kind: 'groupCommand', body: PrintBody } },
              },
            },
          ],
        },
      });
    });

    test('短縮repeatの回数・always句・後置redirectで再帰的な解析を維持する', () => {
      const source = 'repeat $(print 2) { print x } always { print cleanup } >$(print out)';
      const result = parse(source);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'repeatCommand') {
        throw new Error('repeat command required');
      }

      expect(command.count).toMatchObject({
        raw: '$(print 2)',
        parts: [{ kind: 'commandSubstitution', raw: '$(print 2)', body: PrintBody }],
      });
      expect(command.body.items).toHaveLength(1);
      expect(commandFromItem(command.body.items[0])).toMatchObject({
        kind: 'groupCommand',
        body: PrintBody,
        always: { body: { kind: 'groupCommand', body: PrintBody } },
      });
      expect(command.outerSyntax.postBodyRedirects).toMatchObject([
        {
          operator: '>',
          target: {
            raw: '$(print out)',
            parts: [
              {
                kind: 'commandSubstitution',
                body: {
                  items: [
                    {
                      sublist: {
                        first: {
                          first: {
                            kind: 'simpleCommand',
                            syntax: {
                              commandName: { value: 'print' },
                              arguments: [{ raw: 'out' }],
                            },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      ]);
    });

    test('caseの終端演算子が省略された分岐を保持する', () => {
      const result = parse('case x in x) :; esac');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'caseCommand') {
        throw new Error('case command required');
      }

      expect(command.arms[0].terminator).toBeNull();
    });

    test('caseの複数patternと各終端を区別する', () => {
      const source = 'case "$x" in a|b) print one ;& c) print two ;| *) print end ;; esac';
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      if (command.kind !== 'caseCommand') {
        throw new Error('case command required');
      }

      expect(command.subject?.raw).toBe('"$x"');
      expect(command.arms).toMatchObject([
        { patterns: [{ raw: 'a' }, { raw: 'b' }], terminator: { operator: ';&' } },
        { patterns: [{ raw: 'c' }], terminator: { operator: ';|' } },
        { patterns: [{ raw: '*' }], terminator: { operator: ';;' } },
      ]);
      const terminators: (string | null)[] = [];

      for (const arm of command.arms) {
        const terminator = arm.terminator;
        terminators.push(
          terminator
            ? source.slice(terminator.range.start.offset, terminator.range.end.offset)
            : null,
        );
      }

      expect(terminators).toEqual([';&', ';|', ';;']);
    });

    test('ifは終端まで複合構文ASTとして読む', () => {
      const result = parse('if [[ $x = y ]]; then echo ok; fi\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'ifCommand',
        outerSyntax: {
          raw: 'if [[ $x = y ]]; then echo ok; fi',
          keywords: { close: { start: { offset: 31 } } },
        },
        branches: [
          {
            keywords: {
              open: { start: { offset: 0 }, end: { offset: 2 } },
              close: { start: { offset: 17 }, end: { offset: 21 } },
            },
          },
        ],
      });
    });

    test('while後のredirectは同じ複合構文ASTに保持する', () => {
      const result = parse('while read line; do echo $line; done <<< "$names"\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command).toMatchObject({
        kind: 'whileCommand',
        outerSyntax: {
          raw: 'while read line; do echo $line; done <<< "$names"',
          postBodyRedirects: [
            {
              operator: '<<<',
              target: {
                raw: '"$names"',
              },
            },
          ],
        },
      });
      expect(result.ast.syntax.body.items[0]?.terminator?.type).toBe('newline');
    });

    test('改行後のredirectは複合構文ASTに入れない', () => {
      const result = parse('while read line; do echo $line; done\n<<< "$names"\n');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(command).toMatchObject({
        kind: 'whileCommand',
        outerSyntax: { postBodyRedirects: [] },
      });
    });

    test('reserved wordはcommand先頭のときだけ複合コマンドの終端にする', () => {
      const result = parse(
        'if true; then echo fi; fi\nwhile true; do echo done; done\ncase x in x) echo esac;; esac\n',
      );

      expect(result.diagnostics).toEqual([]);
      const commands = [];

      for (const item of result.ast.syntax.body.items) {
        commands.push(commandFromItem(item));
      }

      expect(commands).toMatchObject([
        { kind: 'ifCommand', outerSyntax: { raw: 'if true; then echo fi; fi' } },
        { kind: 'whileCommand', outerSyntax: { raw: 'while true; do echo done; done' } },
        { kind: 'caseCommand', outerSyntax: { raw: 'case x in x) echo esac;; esac' } },
      ]);
    });

    test('算術forのヘッダ内でcomment化した文字列があってもdoneまで読む', () => {
      const result = parse(`for (( i=1; i<=\${#str}; i++ )); do\n  echo $i\ndone\n`);
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command).toMatchObject({
        kind: 'forCommand',
        outerSyntax: { keywords: { close: { start: { offset: 45 } } } },
      });
    });

    test('未終端のreserved commandは次の行の関数定義を吸い込まない', () => {
      const result = parse('if true; then echo ok\nfoo() { echo hi }\n');

      expect(result.diagnostics).toMatchObject([{ kind: 'missingCompoundEnd' }]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'ifCommand',
        outerSyntax: { keywords: { close: null } },
      });
      expect(commandFromItem(result.ast.syntax.body.items[1])).toMatchObject({
        kind: 'functionDefinition',
        syntax: {
          header: {
            names: [
              {
                raw: 'foo',
              },
            ],
          },
        },
      });
    });

    test('二重のif条件を越えて外側のfiまで読む', () => {
      const syntax = 'if';
      const source = 'if if true; then true; fi; then true; fi';
      const end = 'fi';

      const result = parse(`${source} >output\necho after\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${syntax}Command`,
        outerSyntax: {
          raw: `${source} >output`,
          keywords: { close: { start: { offset: source.length - end.length } } },
          postBodyRedirects: [{ operator: '>', target: { raw: 'output' } }],
        },
      });
      expect(commandFromItem(result.ast.syntax.body.items[1])).toMatchObject({
        kind: 'simpleCommand',
        syntax: {
          commandName: { value: 'echo' },
          arguments: [{ raw: 'after' }],
        },
      });
    });

    test('三重のif条件を越えて外側のfiまで読む', () => {
      const syntax = 'if';
      const source = 'if if if true; then true; fi; then true; fi; then true; fi';
      const end = 'fi';

      const result = parse(`${source} >output\necho after\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${syntax}Command`,
        outerSyntax: {
          raw: `${source} >output`,
          keywords: { close: { start: { offset: source.length - end.length } } },
          postBodyRedirects: [{ operator: '>', target: { raw: 'output' } }],
        },
      });
      expect(commandFromItem(result.ast.syntax.body.items[1])).toMatchObject({
        kind: 'simpleCommand',
        syntax: {
          commandName: { value: 'echo' },
          arguments: [{ raw: 'after' }],
        },
      });
    });

    test('条件内のwhileを越えて外側のdoneまで読む', () => {
      const syntax = 'while';
      const source = 'while while false; do true; done; do true; done';
      const end = 'done';

      const result = parse(`${source} >output\necho after\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${syntax}Command`,
        outerSyntax: {
          raw: `${source} >output`,
          keywords: { close: { start: { offset: source.length - end.length } } },
          postBodyRedirects: [{ operator: '>', target: { raw: 'output' } }],
        },
      });
      expect(commandFromItem(result.ast.syntax.body.items[1])).toMatchObject({
        kind: 'simpleCommand',
        syntax: {
          commandName: { value: 'echo' },
          arguments: [{ raw: 'after' }],
        },
      });
    });

    test('条件内のuntilを越えて外側のdoneまで読む', () => {
      const syntax = 'until';
      const source = 'until until true; do false; done; do true; done';
      const end = 'done';

      const result = parse(`${source} >output\necho after\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${syntax}Command`,
        outerSyntax: {
          raw: `${source} >output`,
          keywords: { close: { start: { offset: source.length - end.length } } },
          postBodyRedirects: [{ operator: '>', target: { raw: 'output' } }],
        },
      });
      expect(commandFromItem(result.ast.syntax.body.items[1])).toMatchObject({
        kind: 'simpleCommand',
        syntax: {
          commandName: { value: 'echo' },
          arguments: [{ raw: 'after' }],
        },
      });
    });

    test('if本体の予約語引数で入れ子を開始しない', () => {
      const source = 'if true; then echo if fi; fi';

      const result = parse(`${source}\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${source.split(' ')[0]}Command`,
        outerSyntax: { raw: source },
      });
    });

    test('while本体の予約語引数で入れ子を開始しない', () => {
      const source = 'while false; do echo while done; done';

      const result = parse(`${source}\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${source.split(' ')[0]}Command`,
        outerSyntax: { raw: source },
      });
    });

    test('until本体の予約語引数で入れ子を開始しない', () => {
      const source = 'until true; do echo until done; done';

      const result = parse(`${source}\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${source.split(' ')[0]}Command`,
        outerSyntax: { raw: source },
      });
    });

    test('ループ変数のwhileを構文の開始にしない', () => {
      const source = 'for while in one two; do echo done; done';

      const result = parse(`${source}\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: `${source.split(' ')[0]}Command`,
        outerSyntax: { raw: source },
      });
    });
  });

  describe('後続するヒアドキュメントの原文を複合コマンドへ含める場合', () => {
    test('do形式のループは終端語の後のヒアドキュメントまで保持する', () => {
      const raw = 'while read line; do :; done <<EOF\nbody\nEOF\n';
      const result = parse(`${raw}print next\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'whileCommand',
        outerSyntax: { raw },
        range: { end: { offset: raw.length } },
      });
      expect(commandFromItem(result.ast.syntax.body.items[1])).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: 'print' } },
      });
    });

    test('短縮repeatは単一コマンドのヒアドキュメントまで保持する', () => {
      const raw = 'repeat 3 cat <<EOF\nbody\nEOF\n';
      const result = parse(`${raw}print next\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'repeatCommand',
        outerSyntax: { raw },
        range: { end: { offset: raw.length } },
      });
      expect(commandFromItem(result.ast.syntax.body.items[1])).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: 'print' } },
      });
    });
  });
});
