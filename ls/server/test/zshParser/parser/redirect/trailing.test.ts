import { describe, expect, test } from 'vitest';
import { commandFromItem, parse } from '../helper';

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
