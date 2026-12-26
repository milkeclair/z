import { describe, expect, test } from 'vitest';
import {
  readConditionalLoop,
  readIfBody,
} from '../../../../../src/zshParser/parser/command/compound/conditional';
import { parseList } from '../../../../../src/zshParser/parser/list';
import type { ParseList } from '../../../../../src/zshParser/parser/list/types';
import { parseStateFixture } from '../../../../support/parseStateFixture';
import { readSingleCommand } from '../../../../support/readSingleCommand';

const readList: ParseList = (startState, isEnd) =>
  parseList({
    startState,
    isEnd,
    readCommand: readSingleCommand,
  });

describe('readIfBody', () => {
  describe('分岐のリストを読む場合', () => {
    test('条件と本体だけを読み、外側の終端語を消費しない', () => {
      const initial = parseStateFixture(
        'if first; then second; elif third; then fourth; else fifth; fi',
      );
      const result = readIfBody({
        startState: { ...initial, index: 1 },
        opening: initial.source.tokens[0],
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
      expect(result.nextState.source.tokens[result.nextState.index].value).toBe('fi');
    });
  });
});

describe('readConditionalLoop', () => {
  describe('条件付きループのリストを読む場合', () => {
    test('条件と本体を別々に読んで終了語を外側に残す', () => {
      const initial = parseStateFixture('while first; do second; done');
      const result = readConditionalLoop({
        startState: { ...initial, index: 1 },
        readList,
        kind: 'whileCommand',
      });

      expect(result.node).toMatchObject({
        kind: 'whileCommand',
        condition: { items: [expect.any(Object)] },
        body: { items: [expect.any(Object)] },
      });
      expect(result.nextState.source.tokens[result.nextState.index].value).toBe('done');
    });
  });
});
