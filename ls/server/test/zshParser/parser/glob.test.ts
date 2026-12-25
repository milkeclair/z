import { describe, expect, test } from 'vitest';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';
import { parseSource } from '../../support/parseSource';
import { astContractViolations } from './contractViolations';

describe('Parser.parse', () => {
  describe('括弧付きのglob引数を解析する場合', () => {
    test('括弧付きパターンを一つの引数にする', () => {
      const source = 'print (foo|bar)';
      const expected = [{ raw: '(foo|bar)' }];

      const parsed = parseSource(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(findAll(parsed.ast, 'simpleCommand')[0].syntax.arguments).toMatchObject(expected);
      expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
    });

    test('閉じ括弧に続くコロンも同じ単語へ含める', () => {
      const source = 'print (or any of the parent directories): .git';
      const expected = [{ raw: '(or any of the parent directories):' }, { raw: '.git' }];

      const parsed = parseSource(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(findAll(parsed.ast, 'simpleCommand')[0].syntax.arguments).toMatchObject(expected);
      expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
    });

    test('globの修飾子を一つの引数へ含める', () => {
      const source = 'print *(.)';
      const expected = [{ raw: '*(.)' }];

      const parsed = parseSource(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(findAll(parsed.ast, 'simpleCommand')[0].syntax.arguments).toMatchObject(expected);
      expect(astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source })).toEqual([]);
    });

    test('コマンド位置の括弧はsubshellとして残す', () => {
      const source = 'print x; (print y)';
      const parsed = parseSource(source);

      expect(parsed.diagnostics).toEqual([]);
      expect(findAll(parsed.ast, 'simpleCommand')).toMatchObject([
        { syntax: { commandName: { value: 'print' } } },
        { syntax: { commandName: { value: 'print' } } },
      ]);
    });

    test('閉じていない括弧は構文診断を維持する', () => {
      const parsed = parseSource('print (foo');

      expect(parsed.diagnostics.length).toBeGreaterThan(0);
    });
  });
});
