import { describe, expect, test } from 'vitest';
import { parseList } from '../../../../src/zshParser/parser/list';
import type { ReadCommand } from '../../../../src/zshParser/parser/readers';
import { advanceState, currentToken } from '../../../../src/zshParser/parser/state/cursor';
import { parseStateFixture } from '../../../support/parseStateFixture';

const readCommand: ReadCommand = (commandStart) => ({
  node: {
    kind: 'unknown',
    reason: 'unknownCommand',
    range: currentToken(commandStart).range,
  },
  nextState: advanceState(commandStart),
});

describe('parseList', () => {
  describe('コマンドの読取操作から次の解析位置を受け取る場合', () => {
    test('コマンドを順に読み終端まで進み、入力状態を変更しない', () => {
      const initial = parseStateFixture('first; second\n');

      const list = parseList({
        startState: initial,
        readCommand,
        isEnd: (token) => token.kind === 'eof',
      });

      expect(list.node.items).toHaveLength(2);
      expect(currentToken(list.nextState).kind).toBe('eof');
      expect(currentToken(initial).value).toBe('first');
    });

    test('外側の構文の終端語は消費せず次の状態に残す', () => {
      const initial = parseStateFixture('first; done\n');

      const list = parseList({
        startState: initial,
        readCommand,
        isEnd: (token) => token.kind === 'eof' || token.value === 'done',
      });

      expect(list.node.items).toHaveLength(1);
      expect(currentToken(list.nextState).value).toBe('done');
    });
  });
});
