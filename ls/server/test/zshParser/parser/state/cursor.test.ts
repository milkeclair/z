import { describe, expect, test } from 'vitest';
import { tokenCursor } from '../../../../src/zshParser/parser/state/cursor';
import { parseStateFixture } from '../../../support/parseStateFixture';

describe('currentToken', () => {
  describe('字句位置を参照する場合', () => {
    test('現在位置の字句をそのまま返す', () => {
      const initial = parseStateFixture('echo hi\n');

      expect(tokenCursor(initial).token).toBe(initial.source.tokens[0]);
      expect(tokenCursor(initial).token).toMatchObject({ kind: 'word', value: 'echo' });
    });

    test('字句列の外側では共有するEOFを返す', () => {
      const initial = parseStateFixture('echo hi\n');
      const cursor = { ...initial, index: initial.source.tokens.length };

      expect(tokenCursor(cursor).token).toBe(initial.source.eof);
    });
  });
});

describe('advanceState', () => {
  describe('解析位置を進める場合', () => {
    test('次の位置だけを変更し、元の状態と字句列を保持する', () => {
      const initial = parseStateFixture('echo hi\n');

      const next = tokenCursor(initial).advance();

      expect(next.index).toBe(initial.index + 1);
      expect(tokenCursor(next).token).toMatchObject({ kind: 'whitespace', value: ' ' });
      expect(tokenCursor(initial).token).toMatchObject({ kind: 'word', value: 'echo' });
      expect(next.source).toBe(initial.source);
      expect(next.observations).toBe(initial.observations);
    });

    test('EOFを超えて進めても末尾で停止する', () => {
      const initial = parseStateFixture('echo hi\n');

      const end = tokenCursor(initial).advance(initial.source.tokens.length);

      expect(end.index).toBe(initial.source.tokens.length - 1);
      expect(tokenCursor(end).token).toBe(initial.source.eof);
      expect(tokenCursor(end).advance().index).toBe(end.index);
    });
  });
});

describe('tokenSlice', () => {
  describe('構文の字句範囲を取り出す場合', () => {
    test('終端を省略した場合は現在の字句位置を含めない', () => {
      const initial = parseStateFixture('echo hi\n');
      const cursor = tokenCursor(initial).advance(2);

      expect(tokenCursor(cursor).token).toMatchObject({ kind: 'word', value: 'hi' });
      expect(tokenCursor(cursor).consumed({ start: 0 })).toEqual([
        initial.source.tokens[0],
        initial.source.tokens[1],
      ]);
    });

    test('構文上の終端が現在位置より手前なら明示した範囲を返す', () => {
      const initial = parseStateFixture('echo hi\n');
      const cursor = tokenCursor(initial).advance(initial.source.tokens.length - 2);

      expect(tokenCursor(cursor).token.kind).toBe('newline');
      expect(tokenCursor(cursor).consumed({ start: 0, endExclusive: 1 })).toEqual([
        initial.source.tokens[0],
      ]);
    });
  });
});
