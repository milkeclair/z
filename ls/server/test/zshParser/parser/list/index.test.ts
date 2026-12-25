import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { parseList } from '../../../../src/zshParser/parser/list';
import type { ReadCommand } from '../../../../src/zshParser/parser/readers';
import { createParseState } from '../../../../src/zshParser/parser/state/create';
import { advanceState, currentToken } from '../../../../src/zshParser/parser/state/cursor';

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
      const initial = createParseState(Lexer.tokenize('first; second\n').tokens);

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
      const initial = createParseState(Lexer.tokenize('first; done\n').tokens);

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
