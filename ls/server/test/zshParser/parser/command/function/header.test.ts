import { describe, expect, test } from 'vitest';
import { readFunctionHeader } from '../../../../../src/zshParser/parser/command/function/header';
import { parseStateFixture } from '../../../../support/parseStateFixture';
import { rangeFixture } from '../../../../support/rangeFixture';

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

/** 正常な括弧を閉じた直後の空白と、本体開始の字句を消費していないことを確認する。 */
function expectBodyBoundary(
  tokens: ReturnType<typeof requireHeader>['nextState']['source']['tokens'],
  source: string,
): void {
  const [whitespace, brace] = tokens;

  expect([whitespace, brace]).toMatchObject([
    { kind: 'whitespace', range: { start: { offset: source.indexOf(')') + 1 } } },
    {
      kind: 'operator',
      operatorKind: 'leftBrace',
      range: { start: { offset: source.indexOf('{') } },
    },
  ]);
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
      const source = "function -T first 'second name' () { : }";
      const result = requireHeader(source);

      expect(result.header).toMatchObject({
        form: 'functionKeyword',
        options: [{ name: '-T' }],
        names: [{ raw: 'first' }, { raw: "'second name'" }],
      });
      expectBodyBoundary(result.nextState.source.tokens.slice(result.nextState.index), source);
    });

    test('閉じ括弧がなければ開き括弧と未完成の状態を保持する', () => {
      const source = 'function first ( { : }';
      const openingOffset = source.indexOf('(');
      const result = requireHeader(source);

      expect(result.header.parentheses).toMatchObject({ close: null });
      const {
        source: { tokens },
        index,
      } = result.nextState;

      expect(tokens[index]).toMatchObject({
        kind: 'operator',
        operatorKind: 'leftBrace',
        range: { start: { offset: source.indexOf('{') } },
      });
      expect(result.nextState.observations.diagnostics).toEqual({
        collect: expect.any(Function),
        value: [
          {
            kind: 'missingClosingParen',
            message: 'Missing closing parenthesis in function definition',
            sourceFile: result.sourceFile,
            range: rangeFixture(source, { start: openingOffset, end: openingOffset + 1 }),
          },
        ],
        next: null,
      });
    });
  });

  describe('sh互換のヘッダーを判別する場合', () => {
    test('名前と空括弧からヘッダーを確定する', () => {
      const source = 'first second () { : }';
      const result = requireHeader(source);

      expect(result.header).toMatchObject({
        form: 'shCompatible',
        names: [{ raw: 'first' }, { raw: 'second' }],
      });
      expectBodyBoundary(result.nextState.source.tokens.slice(result.nextState.index), source);
    });

    test('空配列の代入を消費しない', () => {
      expectUnrecognized('items=()');
    });

    test('通常のコマンドを消費しない', () => {
      expectUnrecognized('print ok');
    });
  });
});

describe('readFunctionHeader', () => {
  describe('sh互換のヘッダーと展開を区別する場合', () => {
    test('隣接する空のコマンド置換をヘッダーにしない', () => {
      expectUnrecognized('print $()');
    });

    test('空白だけのコマンド置換をヘッダーにしない', () => {
      expectUnrecognized('print $( )');
    });

    test('行継続を挟む置換もヘッダーにしない', () => {
      expectUnrecognized('print $\\\n()');
    });

    test('単語に隣接するコマンド置換をヘッダーにしない', () => {
      expectUnrecognized('print prefix$()');
    });

    test('エスケープされたドル記号は関数名に残す', () => {
      const source = 'foo\\$() { : }';
      const result = requireHeader(source);

      expect(result.header).toMatchObject({ form: 'shCompatible', names: [{ raw: 'foo\\$' }] });
      expectBodyBoundary(result.nextState.source.tokens.slice(result.nextState.index), source);
    });

    test('ドル記号と括弧が隣接しなければ関数ヘッダーを認識する', () => {
      const source = 'foo$ () { : }';
      const result = requireHeader(source);

      expect(result.header).toMatchObject({ form: 'shCompatible', names: [{ raw: 'foo$' }] });
      expectBodyBoundary(result.nextState.source.tokens.slice(result.nextState.index), source);
    });
  });
});
