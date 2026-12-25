import { describe, expect, test } from 'vitest';
import { advanceState, currentToken } from '../../../../src/zshParser/parser/state/cursor';
import { skipTrivia } from '../../../../src/zshParser/parser/state/trivia';
import { parseStateFixture } from '../../../support/parseStateFixture';

describe('trivia', () => {
  describe('構文の境界まで字句を進める場合', () => {
    test('コメントと改行を越える範囲を読み取り方ごとに区別する', () => {
      const initialParse = parseStateFixture(' \t# comment\n echo hi\n');

      expect(currentToken(skipTrivia(initialParse, 'inline')).kind).toBe('comment');
      expect(currentToken(skipTrivia(initialParse)).kind).toBe('newline');
      expect(currentToken(skipTrivia(initialParse, 'continuing'))).toMatchObject({
        kind: 'word',
        value: 'echo',
      });
    });

    test('字句位置以外の解析状態を維持し、進まない場合は元の参照を返す', () => {
      const initial = parseStateFixture('  echo value');
      const next = skipTrivia(initial);

      expect(next.source).toBe(initial.source);
      expect(next.nesting).toBe(initial.nesting);
      expect(next.observations).toBe(initial.observations);
      expect(skipTrivia(next)).toBe(next);
    });

    test('here-documentの本文と終了語をコメントを含める読み取り方だけが越える', () => {
      const initial = parseStateFixture('cat <<EOF\nbody\nEOF\necho after\n');
      const bodyIndex = initial.source.tokens.findIndex((token) => token.kind === 'hereDocBody');
      const cursor = advanceState(initial, bodyIndex);

      expect(currentToken(skipTrivia(cursor, 'inline')).kind).toBe('hereDocBody');
      expect(currentToken(skipTrivia(cursor, 'continuing'))).toMatchObject({
        kind: 'word',
        value: 'echo',
      });
    });
  });
});
