import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

/** 算術演算の括弧とforヘッダを閉じる括弧を区別して原文全体を保持する。 */
function expectArithmeticHeader(expression: string): void {
  const header = `((i=${expression}; i<4; i++))`;
  const result = parse(`for ${header}; do :; done`);
  const command = listItem(result.ast.syntax.body.items[0]).command;

  expect(result.diagnostics).toEqual([]);

  if (command.kind !== 'forCommand' || command.header.form !== 'arithmetic') {
    throw new Error('arithmetic for required');
  }

  expect(command.header.arithmetic.raw).toBe(header);
}

function expectMissingSeparator(source: string): void {
  expect(parse(source).diagnostics).toContainEqual(
    expect.objectContaining({ kind: 'unexpectedToken' }),
  );
}

describe('Parser.parse', () => {
  describe('算術forの区切りと括弧を識別する場合', () => {
    test('二段の算術括弧をforヘッダの終端と区別する', () => {
      expectArithmeticHeader('((1)+2)');
    });

    test('三段の算術括弧をforヘッダの終端と区別する', () => {
      expectArithmeticHeader('(((1)+2))');
    });

    test('算術forの区切りがない場合を診断する', () => {
      expectMissingSeparator('for ((i=1)); do :; done');
    });

    test('算術forの区切りが一つだけの場合を診断する', () => {
      expectMissingSeparator('for ((i=1; i<3)); do :; done');
    });

    test('算術forの区切りは置換内や括弧内のセミコロンと区別する', () => {
      expect(parse('for ((i=$(print 0; print 1); i<3; i++)); do :; done').diagnostics).toEqual([]);
    });

    test('算術forのヘッダ内でcomment化した文字列があってもdoneまで読む', () => {
      const result = parse(`for (( i=1; i<=\${#str}; i++ )); do\n  echo $i\ndone\n`);
      const command = listItem(result.ast.syntax.body.items[0]).command;

      expect(result.diagnostics).toEqual([]);
      expect(command).toMatchObject({
        kind: 'forCommand',
        outerSyntax: { keywords: { close: { start: { offset: 45 } } } },
      });
    });
  });
});
