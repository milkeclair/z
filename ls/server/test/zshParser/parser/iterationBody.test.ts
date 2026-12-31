import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { printBody } from '../../support/printBody';
import { parse } from './helper';

/** ヘッダの形式によらず、反復構文の本体は同じListNodeとして保持する。 */
function expectPrintBody({
  source,
  kind,
  argument,
}: {
  readonly source: string;
  readonly kind: 'forCommand' | 'selectCommand' | 'foreachCommand';
  readonly argument: string;
}): void {
  const result = parse(source);

  expect(result.diagnostics).toEqual([]);
  expect(listItem(result.ast.syntax.body.items[0]).command).toMatchObject({
    kind,
    body: printBody(argument),
  });
}

describe('Parser.parse', () => {
  describe('反復構文の本体を解析する場合', () => {
    test('通常forの本体を構造として保持する', () => {
      expectPrintBody({
        source: 'for item in one "two three"; do print "$item"; done',
        kind: 'forCommand',
        argument: '"$item"',
      });
    });

    test('算術forの本体を構造として保持する', () => {
      expectPrintBody({
        source: 'for ((i=0; i<3; i++)); do print "$i"; done',
        kind: 'forCommand',
        argument: '"$i"',
      });
    });

    test('selectの本体を構造として保持する', () => {
      expectPrintBody({
        source: 'select item in one two; do print "$item"; done',
        kind: 'selectCommand',
        argument: '"$item"',
      });
    });

    test('foreachの本体を構造として保持する', () => {
      expectPrintBody({
        source: 'foreach item (one two)\nprint "$item"\nend',
        kind: 'foreachCommand',
        argument: '"$item"',
      });
    });

    test('算術forは通常の括弧を含むヘッダ全体を保持する', () => {
      const source = 'for ((i=(1+(2)); i<4; i++)); do print "$i"; done';
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = listItem(result.ast.syntax.body.items[0]).command;

      if (command.kind !== 'forCommand' || command.header.form !== 'arithmetic') {
        throw new Error('arithmetic for required');
      }

      expect(command.header.arithmetic.raw).toBe('((i=(1+(2)); i<4; i++))');
      expect(command.body).toMatchObject(printBody('"$i"'));
    });
  });
});
