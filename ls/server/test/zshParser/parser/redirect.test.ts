import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
  describe('リダイレクトを単語と区別する場合', () => {
    test('fd付きredirectはargumentにしない', () => {
      const result = parse('echo ok 2>&1\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([{ raw: 'ok' }]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '2>&', target: { raw: '1' } }]);
    });

    test('演算子から離れた数値は引数になる', () => {
      const result = parse('echo 2 >out');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([{ raw: '2' }]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '>', target: { raw: 'out' } }]);
    });

    test('プロセス置換を引数に保持し後続のリダイレクトだけを読む', () => {
      const result = parse('echo >(print x) >out');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([
        { raw: '>(print x)', parts: [{ kind: 'processSubstitution', direction: 'output' }] },
      ]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '>', target: { raw: 'out' } }]);
    });

    test('対象がないリダイレクトも演算子と診断を保持する', () => {
      const result = parse('echo >');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toEqual([]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '>', target: null }]);
      expect(result.diagnostics).toMatchObject([
        { kind: 'unexpectedToken', message: 'Missing redirect target after >' },
      ]);
    });
  });

  describe('変数によるFD指定を読む場合', () => {
    test('execで変数に割り当てたFDを閉じる', () => {
      const result = parse('exec {fd}>&-');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toEqual([]);
      expect(command.syntax.redirects).toMatchObject([
        {
          operator: '{fd}>&',
          target: { raw: '-' },
          range: { start: { offset: 5 }, end: { offset: 12 } },
        },
      ]);
    });

    test('引用符付きの波括弧は引数として保持する', () => {
      const result = parse("print '{fd}'>out");
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.arguments).toMatchObject([{ raw: "'{fd}'" }]);
      expect(command.syntax.redirects).toMatchObject([{ operator: '>', target: { raw: 'out' } }]);
    });

    test('先頭にある変数FDのリダイレクトをグループと区別する', () => {
      const result = parse('{log_fd}>out print hello');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(result.diagnostics).toEqual([]);
      expect(command.syntax.redirects).toMatchObject([
        { operator: '{log_fd}>', target: { raw: 'out' } },
      ]);
      expect(command.syntax.arguments).toMatchObject([{ raw: 'hello' }]);
    });
  });
});
