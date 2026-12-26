import { describe, expect, test } from 'vitest';
import { skipTrivia } from '../../../../src/zshParser/parser/state/trivia';
import { parseStateFixture } from '../../../support/parseStateFixture';

describe('trivia', () => {
  describe('構文の境界まで字句を進める場合', () => {
    test('コメントと改行を越える範囲を読み取り方ごとに区別する', () => {
      const source = ' \t# comment\n echo hi\n';
      const initial = parseStateFixture(source);
      const { tokens } = initial.source;

      const inline = skipTrivia(initial, 'inline');
      const withoutNewline = skipTrivia(initial);
      const continuing = skipTrivia(initial, 'continuing');

      expect(tokens[inline.index]).toMatchObject({
        kind: 'comment',
        range: { start: { offset: source.indexOf('#') } },
      });
      expect(tokens[withoutNewline.index]).toMatchObject({
        kind: 'newline',
        range: { start: { offset: source.indexOf('\n') } },
      });
      expect(tokens[continuing.index]).toMatchObject({
        kind: 'word',
        value: 'echo',
        range: { start: { offset: source.indexOf('echo') } },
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
      const source = 'cat <<EOF\nbody\nEOF\necho after\n';
      const initial = parseStateFixture(source);
      const { tokens } = initial.source;
      const bodyIndex = 5;

      expect(tokens[bodyIndex]).toMatchObject({
        kind: 'hereDocBody',
        range: { start: { offset: source.indexOf('body') } },
      });

      const cursor = { ...initial, index: bodyIndex };
      const continuing = skipTrivia(cursor, 'continuing');

      expect(skipTrivia(cursor, 'inline')).toBe(cursor);
      expect(tokens[continuing.index]).toMatchObject({
        kind: 'word',
        value: 'echo',
        range: { start: { offset: source.indexOf('echo') } },
      });
    });
  });
});
