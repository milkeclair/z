import { describe, expect, test } from 'vitest';
import { readFunctionHeader } from '../../../../../src/zshParser/parser/command/function/header';
import { currentToken } from '../../../../../src/zshParser/parser/state/cursor';
import { skipTrivia } from '../../../../../src/zshParser/parser/state/trivia';
import { parseStateFixture } from '../../../../support/parseStateFixture';

describe('readFunctionHeader', () => {
  describe('ヘッダーだけを読む場合', () => {
    test('オプションと引用した名前を順に構築し、次の本体を消費しない', () => {
      const state = parseStateFixture("function -T first 'second name' () { : }");
      const result = readFunctionHeader(state);

      expect(result.header).toMatchObject({
        form: 'functionKeyword',
        options: [{ name: '-T' }],
        names: [{ raw: 'first' }, { raw: "'second name'" }],
      });
      expect(currentToken(skipTrivia(result.nextState))).toMatchObject({
        kind: 'operator',
        operatorKind: 'leftBrace',
      });
      expect(state.index).toBe(0);
    });

    test('閉じ括弧がなければ開き括弧と未完成の状態を保持する', () => {
      const state = parseStateFixture('function first ( { : }');
      const result = readFunctionHeader(state);

      expect(result.header.parentheses).toMatchObject({ close: null });
      expect(currentToken(result.nextState)).toMatchObject({
        kind: 'operator',
        operatorKind: 'leftBrace',
      });
      expect(result.nextState.observations.diagnostics).not.toBeNull();
    });
  });
});
