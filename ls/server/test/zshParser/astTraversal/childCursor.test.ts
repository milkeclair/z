import { describe, expect, test, vi } from 'vitest';
import { childCursor } from '../../../src/zshParser/astTraversal/childCursor';
import { Lexer } from '../../../src/zshParser/lexer';
import { Parser } from '../../../src/zshParser/parser';

function nodes() {
  return Parser.parse(Lexer.tokenize('print a; print b; print c').tokens).ast.syntax.body.items;
}

describe('childCursor', () => {
  describe('遅延する子の列を構築する場合', () => {
    test('先行する子を読み終えてから後続の列を作る', () => {
      const [first, second] = nodes();
      const later = vi.fn(() => childCursor(second));
      const cursor = childCursor(first, later);

      expect(cursor?.node).toBe(first);
      expect(later).not.toHaveBeenCalled();
      expect(cursor?.tail()?.node).toBe(second);
      expect(later).toHaveBeenCalledTimes(1);
    });

    test('空のグループを飛ばして順序を保ち、同じカーソルを再利用できる', () => {
      const [first, second, third] = nodes();
      const cursor = childCursor(null, [first, second], null, third);

      expect(cursor?.node).toBe(first);
      expect(cursor?.tail()?.node).toBe(second);
      expect(cursor?.tail()?.node).toBe(second);
      expect(cursor?.tail()?.tail()?.node).toBe(third);
      expect(cursor?.tail()?.tail()?.tail()).toBeNull();
    });

    test('既存のカーソルを唯一の列として渡した場合はその参照を保持する', () => {
      const [first, second] = nodes();
      const cursor = childCursor([first, second]);

      expect(childCursor(cursor)).toBe(cursor);
    });
  });
});
