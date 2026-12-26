import { describe, expect, test } from 'vitest';
import { commandFromItem, PrintBody, parse } from './helper';

/** ヘッダの形式によらず、反復構文の本体は同じListNodeとして保持する。 */
function expectPrintBody(
  source: string,
  kind: 'forCommand' | 'selectCommand' | 'foreachCommand',
): void {
  const result = parse(source);

  expect(result.diagnostics).toEqual([]);
  expect(commandFromItem(result.ast.syntax.body.items[0])).toMatchObject({
    kind,
    body: PrintBody,
  });
}

describe('Parser.parse', () => {
  describe('反復構文の本体を解析する場合', () => {
    test('通常forの本体を構造として保持する', () => {
      expectPrintBody('for item in one "two three"; do print "$item"; done', 'forCommand');
    });

    test('算術forの本体を構造として保持する', () => {
      expectPrintBody('for ((i=0; i<3; i++)); do print "$i"; done', 'forCommand');
    });

    test('selectの本体を構造として保持する', () => {
      expectPrintBody('select item in one two; do print "$item"; done', 'selectCommand');
    });

    test('foreachの本体を構造として保持する', () => {
      expectPrintBody('foreach item (one two)\nprint "$item"\nend', 'foreachCommand');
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
  });
});
