import { describe, expect, test } from 'vitest';
import { cursorAt } from '../../src/connection/ast/cursor';
import { completionAtCursor } from '../../src/connection/completionContext';
import { cursorFixture } from '../support/cursorFixture';

function context(marked: string) {
  const request = cursorFixture(marked, 'file:///sample.zsh');
  const cursor = cursorAt(request);

  if (!cursor) {
    throw new Error('cursor required');
  }

  return completionAtCursor(cursor, request.document.positionAt(request.offset));
}

describe('completionAtCursor', () => {
  describe('コマンド名の補完が可能か判断する場合', () => {
    test('静的なコマンド名の途中では接頭辞を返す', () => {
      expect(context('gre¦et')).toMatchObject({ prefix: 'gre' });
    });

    test('通常引数やcommand修飾子を用いた呼び出しでは補完しない', () => {
      expect(context('print gre¦et')).toBeNull();
      expect(context('command gre¦et')).toBeNull();
    });

    test('パイプの後ろでは新しいコマンド名の補完を可能にする', () => {
      expect(context('print value | ¦')).toMatchObject({ prefix: '' });
    });
  });
});
