import { describe, expect, test } from 'vitest';
import { cursorAt } from '../../../src/connection/ast/cursor';
import { cursorFixture } from '../../support/cursorFixture';

describe('cursorAt', () => {
  describe('入力中のカーソルに対応する構文を選択する場合', () => {
    test('末尾の空白では直前の構文を選び、入力位置は変更しない', () => {
      const request = cursorFixture('greet  ¦');

      const cursor = cursorAt(request);

      expect(cursor).toMatchObject({
        offset: request.offset,
        syntax: { token: { kind: 'word', value: 'greet' } },
      });
      expect(cursor?.syntax.path).toContainEqual(
        expect.objectContaining({ kind: 'simpleCommand' }),
      );
    });

    test('コメント中では構文を選択しない', () => {
      expect(cursorAt(cursorFixture('greet # co¦mment'))).toBeNull();
    });

    test('ヒアドキュメント本文中では構文を選択しない', () => {
      expect(cursorAt(cursorFixture('cat <<EOF\nhe¦llo\nEOF\n'))).toBeNull();
    });
  });
});
