import { describe, expect, test } from 'vitest';
import {
  advanceState,
  currentToken,
  tokenSlice,
} from '../../../../src/zshParser/parser/state/cursor';
import { parseStateFixture } from '../../../support/parseStateFixture';

describe('currentToken', () => {
  describe('字句位置を参照する場合', () => {
    test('現在位置の字句をそのまま返す', () => {
      const initial = parseStateFixture('echo hi\n');

      expect(currentToken(initial)).toBe(initial.source.tokens[0]);
      expect(currentToken(initial)).toMatchObject({ kind: 'word', value: 'echo' });
    });

    test('字句列の外側では共有するEOFを返す', () => {
      const initial = parseStateFixture('echo hi\n');
      const cursor = { ...initial, index: initial.source.tokens.length };

      expect(currentToken(cursor)).toBe(initial.source.eof);
    });
  });
});

describe('advanceState', () => {
  describe('解析位置を進める場合', () => {
    test('次の位置だけを変更し、元の状態と字句列を保持する', () => {
      const initial = parseStateFixture('echo hi\n');

      const next = advanceState(initial);

      expect(next.index).toBe(initial.index + 1);
      expect(currentToken(next)).toMatchObject({ kind: 'whitespace', value: ' ' });
      expect(currentToken(initial)).toMatchObject({ kind: 'word', value: 'echo' });
      expect(next.source).toBe(initial.source);
      expect(next.observations).toBe(initial.observations);
    });

    test('EOFを超えて進めても末尾で停止する', () => {
      const initial = parseStateFixture('echo hi\n');

      const end = advanceState(initial, initial.source.tokens.length);

      expect(end.index).toBe(initial.source.tokens.length - 1);
      expect(currentToken(end)).toBe(initial.source.eof);
      expect(advanceState(end).index).toBe(end.index);
    });
  });
});

describe('tokenSlice', () => {
  describe('構文の字句範囲を取り出す場合', () => {
    test('終端を省略した場合は現在の字句位置を含めない', () => {
      const initial = parseStateFixture('echo hi\n');
      const cursor = advanceState(initial, 2);

      expect(currentToken(cursor)).toMatchObject({ kind: 'word', value: 'hi' });
      expect(tokenSlice(cursor, { start: 0 })).toEqual([
        initial.source.tokens[0],
        initial.source.tokens[1],
      ]);
    });

    test('構文上の終端が現在位置より手前なら明示した範囲を返す', () => {
      const initial = parseStateFixture('echo hi\n');
      const cursor = advanceState(initial, initial.source.tokens.length - 2);

      expect(currentToken(cursor).kind).toBe('newline');
      expect(tokenSlice(cursor, { start: 0, endExclusive: 1 })).toEqual([initial.source.tokens[0]]);
    });
  });
});
