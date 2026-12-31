import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parseSource } from '../../support/parseSource';
import { astContractViolations } from './contractViolations';

function expectGlobArguments(source: string, expected: readonly { readonly raw: string }[]): void {
  const parsed = parseSource(source);

  expect(parsed.diagnostics).toEqual([]);
  expect(parsed.ast.syntax.body.items).toHaveLength(1);
  expect(listItem(parsed.ast.syntax.body.items[0]).simple.syntax.arguments).toMatchObject(expected);
  expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
}

describe('Parser.parse', () => {
  describe('括弧付きのglob引数を解析する場合', () => {
    test('括弧付きパターンを一つの引数にする', () => {
      expectGlobArguments('print (foo|bar)', [{ raw: '(foo|bar)' }]);
    });

    test('閉じ括弧に続くコロンも同じ単語へ含める', () => {
      expectGlobArguments('print (or any of the parent directories): .git', [
        { raw: '(or any of the parent directories):' },
        { raw: '.git' },
      ]);
    });

    test('globの修飾子を一つの引数へ含める', () => {
      expectGlobArguments('print *(.)', [{ raw: '*(.)' }]);
    });

    test('コマンド位置の括弧はsubshellとして残す', () => {
      const parsed = parseSource('print x; (print y)');

      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.ast.syntax.body.items).toHaveLength(2);
      expect(listItem(parsed.ast.syntax.body.items[0]).simple.syntax).toMatchObject({
        commandName: { value: 'print' },
        arguments: [{ raw: 'x' }],
      });

      const subshell = listItem(parsed.ast.syntax.body.items[1]).command;

      if (subshell.kind !== 'subshellCommand') {
        throw new Error('subshell required');
      }

      expect(subshell.body.items).toHaveLength(1);
      expect(listItem(subshell.body.items[0]).simple.syntax).toMatchObject({
        commandName: { value: 'print' },
        arguments: [{ raw: 'y' }],
      });
    });

    test('閉じていない括弧は構文診断を維持する', () => {
      const parsed = parseSource('print (foo');

      expect(parsed.diagnostics.length).toBeGreaterThan(0);
    });
  });
});
