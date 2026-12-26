import { describe, expect, test } from 'vitest';
import { readFunctionHeader } from '../../../../../src/zshParser/parser/command/function/header';
import { currentToken } from '../../../../../src/zshParser/parser/state/cursor';
import { skipTrivia } from '../../../../../src/zshParser/parser/state/trivia';
import { parseStateFixture } from '../../../../support/parseStateFixture';

/** ヘッダーの解析結果と、解析前の状態が変更されないことを確認する。 */
function requireHeader(source: string) {
  const initialParse = parseStateFixture(source);
  const result = readFunctionHeader(initialParse);

  if (result === null) {
    throw new Error('function header required');
  }

  expect(initialParse.index).toBe(0);
  expect(initialParse.observations.diagnostics).toBeNull();

  return { ...result, sourceFile: initialParse.source.sourceFile };
}

function expectUnrecognized(source: string): void {
  const initialParse = parseStateFixture(source);

  expect(readFunctionHeader(initialParse)).toBeNull();
  expect(initialParse.index).toBe(0);
  expect(initialParse.observations.diagnostics).toBeNull();
}

describe('readFunctionHeader', () => {
  describe('ヘッダーだけを読む場合', () => {
    test('オプションと引用した名前を順に構築し、次の本体を消費しない', () => {
      const result = requireHeader("function -T first 'second name' () { : }");

      expect(result.header).toMatchObject({
        form: 'functionKeyword',
        options: [{ name: '-T' }],
        names: [{ raw: 'first' }, { raw: "'second name'" }],
      });
      expect(currentToken(skipTrivia(result.nextState))).toMatchObject({
        kind: 'operator',
        operatorKind: 'leftBrace',
      });
    });

    test('閉じ括弧がなければ開き括弧と未完成の状態を保持する', () => {
      const source = 'function first ( { : }';
      const openingOffset = source.indexOf('(');
      const result = requireHeader(source);

      expect(result.header.parentheses).toMatchObject({ close: null });
      expect(currentToken(result.nextState)).toMatchObject({
        kind: 'operator',
        operatorKind: 'leftBrace',
      });
      expect(result.nextState.observations.diagnostics).toEqual({
        value: [
          {
            kind: 'missingClosingParen',
            message: 'Missing closing parenthesis in function definition',
            sourceFile: result.sourceFile,
            range: {
              start: { offset: openingOffset, line: 0, character: openingOffset },
              end: { offset: openingOffset + 1, line: 0, character: openingOffset + 1 },
            },
          },
        ],
        next: null,
      });
    });
  });

  describe('sh互換のヘッダーを判別する場合', () => {
    test('名前と空括弧からヘッダーを確定する', () => {
      const result = requireHeader('first second () { : }');

      expect(result.header).toMatchObject({
        form: 'shCompatible',
        names: [{ raw: 'first' }, { raw: 'second' }],
      });
      expect(currentToken(skipTrivia(result.nextState))).toMatchObject({
        operatorKind: 'leftBrace',
      });
    });

    test('空配列の代入を消費しない', () => {
      expectUnrecognized('items=()');
    });

    test('通常のコマンドを消費しない', () => {
      expectUnrecognized('print ok');
    });
  });
});
