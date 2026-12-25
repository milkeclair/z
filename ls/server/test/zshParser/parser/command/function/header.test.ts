import { describe, expect, test } from 'vitest';
import { readFunctionHeader } from '../../../../../src/zshParser/parser/command/function/header';
import { currentToken } from '../../../../../src/zshParser/parser/state/cursor';
import { skipTrivia } from '../../../../../src/zshParser/parser/state/trivia';
import { parseStateFixture } from '../../../../support/parseStateFixture';

describe('readFunctionHeader', () => {
  describe('ヘッダーだけを読む場合', () => {
    test('オプションと引用した名前を順に構築し、次の本体を消費しない', () => {
      const initialParse = parseStateFixture("function -T first 'second name' () { : }");
      const result = readFunctionHeader(initialParse);

      expect(result.header).toMatchObject({
        form: 'functionKeyword',
        options: [{ name: '-T' }],
        names: [{ raw: 'first' }, { raw: "'second name'" }],
      });
      expect(currentToken(skipTrivia(result.nextState))).toMatchObject({
        kind: 'operator',
        operatorKind: 'leftBrace',
      });
      expect(initialParse.index).toBe(0);
    });

    test('閉じ括弧がなければ開き括弧と未完成の状態を保持する', () => {
      const source = 'function first ( { : }';
      const initialParse = parseStateFixture(source);
      const openingOffset = source.indexOf('(');
      const result = readFunctionHeader(initialParse);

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
            sourceFile: initialParse.source.sourceFile,
            range: {
              start: { offset: openingOffset, line: 0, character: openingOffset },
              end: { offset: openingOffset + 1, line: 0, character: openingOffset + 1 },
            },
          },
        ],
        next: null,
      });
      expect(initialParse.observations.diagnostics).toBeNull();
    });
  });
});
