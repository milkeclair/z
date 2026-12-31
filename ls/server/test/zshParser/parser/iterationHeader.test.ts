import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

/** 変数名と列挙値の両方を原文順に検証し、省略と明示的な空列も区別する。 */
function expectVariableHeader(
  source: string,
  expected: { readonly variables: readonly string[]; readonly words: readonly string[] | null },
): void {
  const result = parse(source);
  const command = listItem(result.ast.syntax.body.items[0]).command;

  expect(result.diagnostics).toEqual([]);

  if (command.kind !== 'forCommand' || command.header.form !== 'variables') {
    throw new Error('variable for required');
  }

  expect(command.header.variables).toMatchObject(expected.variables.map((raw) => ({ raw })));

  if (expected.words === null) {
    expect(command.header.words).toBeNull();
  } else {
    expect(command.header.words).toMatchObject(expected.words.map((raw) => ({ raw })));
  }
}

function expectMissingVariable(source: string, syntax: 'for' | 'select' | 'foreach'): void {
  expect(parse(source).diagnostics).toContainEqual(
    expect.objectContaining({
      kind: 'unexpectedToken',
      message: `Expected loop variable after ${syntax}`,
    }),
  );
}

describe('Parser.parse', () => {
  describe('ループ変数と列挙値を解析する場合', () => {
    test('複数の反復変数と列挙値を原文順に保持する', () => {
      expectVariableHeader('for first second in alpha beta gamma; do :; done', {
        variables: ['first', 'second'],
        words: ['alpha', 'beta', 'gamma'],
      });
    });

    test('doという名前のループ変数を保持する', () => {
      expectVariableHeader('for do in one; do print "$do"; done', {
        variables: ['do'],
        words: ['one'],
      });
    });

    test('inという名前のループ変数を保持する', () => {
      expectVariableHeader('for in in one; do print "$in"; done', {
        variables: ['in'],
        words: ['one'],
      });
    });

    test('括弧で囲んだ列挙値を保持する', () => {
      expectVariableHeader('for item (one two); do print "$item"; done', {
        variables: ['item'],
        words: ['one', 'two'],
      });
    });

    test('列挙値の指定がないforヘッダを保持する', () => {
      expectVariableHeader('for item; do :; done', { variables: ['item'], words: null });
    });

    test('空の列挙値を明示したforヘッダを保持する', () => {
      expectVariableHeader('for item in; do :; done', { variables: ['item'], words: [] });
    });
  });

  describe('必須のループ変数が欠ける場合', () => {
    test('forの変数不足を診断する', () => {
      expectMissingVariable('for ; do :; done', 'for');
    });

    test('selectの変数不足を診断する', () => {
      expectMissingVariable('select ; do :; done', 'select');
    });

    test('foreachの変数不足を診断する', () => {
      expectMissingVariable('foreach (one two)\n:\nend', 'foreach');
    });
  });
});
