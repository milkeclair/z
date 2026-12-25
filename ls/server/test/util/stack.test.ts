import { describe, expect, test } from 'vitest';
import { pushStack, stackInsertionOrder, stackValues } from '../../src/util/stack';

describe('stackInsertionOrder', () => {
  describe('スタックを追加された順の配列にする場合', () => {
    test('空のスタックから空の配列を返す', () => {
      expect(stackInsertionOrder(null)).toEqual([]);
    });

    test('追加順と同じ順に返し、スタックの参照関係を変更しない', () => {
      const first = { name: 'first' };
      const second = { name: 'second' };
      const original = pushStack(first);
      const stack = pushStack(second, original);

      const values = stackInsertionOrder(stack);

      expect(values).toEqual([first, second]);
      expect(values[0]).toBe(first);
      expect(values[1]).toBe(second);
      expect(stack.next).toBe(original);
      expect(Array.from(stackValues(stack))).toEqual([second, first]);
    });

    test('同じ値を追加しても順序と個数を維持する', () => {
      const stack = pushStack('first', pushStack('second', pushStack('first')));

      expect(stackInsertionOrder(stack)).toEqual(['first', 'second', 'first']);
    });
  });
});
