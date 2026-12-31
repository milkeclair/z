import { describe, expect, test } from 'vitest';
import { commandFromItem, parse, printBody, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
  describe('条件節の予約語を読む場合', () => {
    test('引用した予約語は複合コマンドの開始として扱わない', () => {
      const result = parse("'foreach' item");

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: "'foreach'" } },
      });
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
  });
});

describe('Parser.parse', () => {
  describe('repeatの回数がない場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('caseの比較対象やパターンがない場合', () => {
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

      const result = parse(source);
      const patternEnd = source.indexOf(')');

      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          kind: 'unexpectedToken',
          message: 'Expected case pattern',
          range: {
            start: { offset: patternEnd, line: 0, character: patternEnd },
            end: { offset: patternEnd + 1, line: 0, character: patternEnd + 1 },
          },
        }),
      ]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind: 'caseCommand',
        subject: { raw: 'x' },
        arms: [{ patterns: [], terminator: { operator: ';;' } }],
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('esac') } } } },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('repeatが閉じていない場合', () => {
    test('repeatのdo形式が未終端なら構文診断を返す', () => {
      expect(parse('repeat 3 do print x').diagnostics).toMatchObject([
        { kind: 'missingCompoundEnd' },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('ifの節を対応付ける場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('repeatの本体を読む場合', () => {
    test('do形式のrepeat本体を構造として保持する', () => {
      const source = 'repeat 3 do print ok; done';
      const kind = 'repeatCommand';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
        kind,
        count: { raw: '3' },
        outerSyntax: { keywords: { close: { start: { offset: source.indexOf('done') } } } },
        body: printBody('ok'),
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
        body: printBody('ok'),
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
                first: { first: { kind: 'groupCommand', body: printBody('ok') } },
              },
            },
          ],
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('短縮形のrepeatを読む場合', () => {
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
        parts: [{ kind: 'commandSubstitution', raw: '$(print 2)', body: printBody('2') }],
      });
      expect(command.body.items).toHaveLength(1);
      expect(commandFromItem(command.body.items[0])).toMatchObject({
        kind: 'groupCommand',
        body: printBody('x'),
        always: { body: { kind: 'groupCommand', body: printBody('cleanup') } },
      });
      expect(command.outerSyntax.postBodyRedirects).toMatchObject([
        {
          operator: '>',
          target: {
            raw: '$(print out)',
            parts: [
              {
                kind: 'commandSubstitution',
                body: printBody('out'),
              },
            ],
          },
        },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('caseの終端演算子を省略する場合', () => {
    test('caseの終端演算子が省略された分岐を保持する', () => {
      const result = parse('case x in x) :; esac');
      const command = commandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'caseCommand') {
        throw new Error('case command required');
      }

      expect(command.arms[0].terminator).toBeNull();
    });
  });
});

describe('Parser.parse', () => {
  describe('caseに複数のパターンがある場合', () => {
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
        {
          patterns: [{ raw: 'a' }, { raw: 'b' }],
          terminator: { operator: ';&' },
          body: printBody('one'),
        },
        { patterns: [{ raw: 'c' }], terminator: { operator: ';|' }, body: printBody('two') },
        { patterns: [{ raw: '*' }], terminator: { operator: ';;' }, body: printBody('end') },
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
  });
});

describe('Parser.parse', () => {
  describe('ifの終端を判定する場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('複合コマンドの後ろにリダイレクトがある場合', () => {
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
  });
});

describe('Parser.parse', () => {
  describe('予約語からコマンドを判別する場合', () => {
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
  });
});

describe('Parser.parse', () => {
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
