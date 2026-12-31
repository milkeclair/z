import { describe, expect, test } from 'vitest';
import { commandFromItem, parse, requireSimpleCommand } from './helper';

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
        const condition = requireSimpleCommand(branch.condition.items[0]);
        expect(condition.syntax.commandName?.value).toBe('print');
        conditionArguments.push(condition.syntax.arguments[0].raw);
      }

      expect(conditionArguments).toEqual(['first', 'second', 'third']);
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
        requireSimpleCommand(command.branches[0].condition.items[0]).syntax.commandName?.value,
      ).toBe('ready');
      expect(
        requireSimpleCommand(command.branches[1].condition.items[0]).syntax.commandName?.value,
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
