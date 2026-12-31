import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

describe('Parser.parse', () => {
  describe('条件節の予約語を読む場合', () => {
    test('引用した予約語は複合コマンドの開始として扱わない', () => {
      const result = parse("'foreach' item");

      expect(result.diagnostics).toEqual([]);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: "'foreach'" } },
      });
    });

    test('複数のelif条件を出現順に保持する', () => {
      const result = parse(
        'if print first; then :; elif print second; then :; elif print third; then :; fi',
      );
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);

      if (command.kind !== 'ifCommand') {
        throw new Error('if command required');
      }

      const conditionArguments: string[] = [];

      for (const branch of command.branches) {
        expect(branch.condition.items).toHaveLength(1);
        const condition = listItem(branch.condition.items[0]).simple;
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
      const command = listItem(result.ast.syntax.body.items[0]).command;

      if (command.kind !== 'ifCommand') {
        throw new Error('if command required');
      }

      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(command.branches).toHaveLength(2);
      expect(command.branches[0].condition.items).toHaveLength(1);
      expect(command.branches[1].condition.items).toHaveLength(1);
      expect(
        listItem(command.branches[0].condition.items[0]).simple.syntax.commandName?.value,
      ).toBe('ready');
      expect(
        listItem(command.branches[1].condition.items[0]).simple.syntax.commandName?.value,
      ).toBe('other');
      expect(command.branches[0].body.items).toHaveLength(1);
      expect(command.branches[1].body.items).toHaveLength(1);
      expect(command.elseBody?.items).toHaveLength(1);
      expect(command.outerSyntax.postBodyRedirects[0].target?.raw).toBe('out');

      const first = listItem(command.branches[0].body.items[0]).command;
      const second = listItem(command.branches[1].body.items[0]).command;
      const fallback = listItem(command.elseBody?.items[0]).command;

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
      const command = listItem(result.ast.syntax.body.items[0]).command;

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
        commands.push(listItem(item).command);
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
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'ifCommand',
        outerSyntax: { keywords: { close: null } },
      });
      expect(listItem(result.ast.syntax.body.items[1]).command).toMatchObject({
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
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'whileCommand',
        outerSyntax: { raw },
        range: { end: { offset: raw.length } },
      });
      expect(listItem(result.ast.syntax.body.items[1]).command).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: 'print' } },
      });
    });

    test('短縮repeatは単一コマンドのヒアドキュメントまで保持する', () => {
      const raw = 'repeat 3 cat <<EOF\nbody\nEOF\n';
      const result = parse(`${raw}print next\n`);

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(2);
      expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
        kind: 'repeatCommand',
        outerSyntax: { raw },
        range: { end: { offset: raw.length } },
      });
      expect(listItem(result.ast.syntax.body.items[1]).command).toMatchObject({
        kind: 'simpleCommand',
        syntax: { commandName: { value: 'print' } },
      });
    });
  });
});
