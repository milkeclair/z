import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../../src/zshParser/lexer';
import {
  readConditionalLoopBody,
  readIfBody,
} from '../../../../../src/zshParser/parser/command/compound/conditional';
import { parseList } from '../../../../../src/zshParser/parser/list';
import type { ParseList } from '../../../../../src/zshParser/parser/list/types';
import { createParseState } from '../../../../../src/zshParser/parser/state/create';
import { advanceState, currentToken } from '../../../../../src/zshParser/parser/state/cursor';

const readList: ParseList = (startState, isEnd) =>
  parseList({
    state: startState,
    isEnd,
    readCommand: (commandStart) => ({
      node: { kind: 'unknown', reason: 'unknownCommand', range: currentToken(commandStart).range },
      nextState: advanceState(commandStart),
    }),
  });

describe('readIfBody', () => {
  describe('分岐のリストを読む場合', () => {
    test('条件と本体だけを読み、外側の終端語を消費しない', () => {
      const initial = createParseState(
        Lexer.tokenize('if first; then second; elif third; then fourth; else fifth; fi').tokens,
      );
      const result = readIfBody({
        startState: advanceState(initial),
        opening: currentToken(initial),
        readList,
      });

      expect(result.node).toMatchObject({
        kind: 'ifCommand',
        branches: [
          { condition: { items: [expect.any(Object)] }, body: { items: [expect.any(Object)] } },
          { condition: { items: [expect.any(Object)] }, body: { items: [expect.any(Object)] } },
        ],
        elseBody: { items: [expect.any(Object)] },
      });
      expect(currentToken(result.nextState).value).toBe('fi');
    });
  });
});

describe('readConditionalLoopBody', () => {
  describe('条件付きループのリストを読む場合', () => {
    test('条件と本体を別々に読んで終了語を外側に残す', () => {
      const initial = createParseState(Lexer.tokenize('while first; do second; done').tokens);
      const result = readConditionalLoopBody({
        startState: advanceState(initial),
        readList,
        kind: 'whileCommand',
      });

      expect(result.node).toMatchObject({
        kind: 'whileCommand',
        condition: { items: [expect.any(Object)] },
        body: { items: [expect.any(Object)] },
      });
      expect(currentToken(result.nextState).value).toBe('done');
    });
  });
});
