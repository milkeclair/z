import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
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
