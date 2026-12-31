import { describe, expect, test } from 'vitest';
import { parseList } from '../../../../src/zshParser/parser/list';
import { parseStateFixture } from '../../../support/parseStateFixture';
import { readSingleCommand } from '../../../support/readSingleCommand';

type ListToken = ReturnType<typeof parseStateFixture>['source']['tokens'][number];

function fileEnd(token: ListToken) {
  return token.kind === 'eof';
}

function listEnd(token: ListToken) {
  return fileEnd(token) || token.value === 'done';
}

describe('parseList', () => {
  describe('コマンドの読取操作から次の解析位置を受け取る場合', () => {
    test('コマンドを順に読み終端まで進み、入力状態を変更しない', () => {
      const initial = parseStateFixture('first; second\n');

      const list = parseList({
        startState: initial,
        readCommand: readSingleCommand,
        isEnd: fileEnd,
      });

      expect(list.node.items).toHaveLength(2);
      expect(list.nextState.index).toBe(initial.source.tokens.length - 1);
      expect(list.nextState.source.tokens[list.nextState.index]).toBe(initial.source.eof);
      expect(initial.index).toBe(0);
      expect(initial.source.tokens[initial.index].value).toBe('first');
    });

    test('外側の構文の終端語は消費せず次の状態に残す', () => {
      const initial = parseStateFixture('first; done\n');

      const list = parseList({
        startState: initial,
        readCommand: readSingleCommand,
        isEnd: listEnd,
      });

      expect(list.node.items).toHaveLength(1);
      expect(list.nextState.source.tokens[list.nextState.index].value).toBe('done');
    });
  });
});
