import { describe, expect, test } from 'vitest';
import { conditionalRules } from '../../../../../src/zshParser/parser/command/compound/conditional';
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

describe('conditionalRules.if', () => {
  describe('分岐のリストを読む場合', () => {
    test('条件と本体だけを読み、外側の終端語を消費しない', () => {
      const initial = parseStateFixture(
        'if first; then second; elif third; then fourth; else fifth; fi',
      );
      const result = conditionalRules.if.read({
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

describe('conditionalRules.while', () => {
  describe('条件付きループのリストを読む場合', () => {
    test('条件と本体を別々に読んで終了語を外側に残す', () => {
      const initial = parseStateFixture('while first; do second; done');
      const result = conditionalRules.while.read({
        startState: { ...initial, index: 1 },
        readList,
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

describe('conditionalRules.until', () => {
  describe('条件が成立するまで繰り返す場合', () => {
    test('whileと同じ終了語を使い、異なるコマンド種別を返す', () => {
      const initial = parseStateFixture('until first; do second; done');
      const result = conditionalRules.until.read({
        startState: { ...initial, index: 1 },
        readList,
      });

      expect(result.node.kind).toBe('untilCommand');
      expect(result.nextState.source.tokens[result.nextState.index].value).toBe(
        conditionalRules.until.close,
      );
    });
  });
});
