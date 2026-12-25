import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { createParseState } from '../../../../src/zshParser/parser/state/create';
import { advanceState, currentToken } from '../../../../src/zshParser/parser/state/cursor';
import { skipTrivia } from '../../../../src/zshParser/parser/state/trivia';

describe('trivia', () => {
  describe('構文の境界まで字句を進める場合', () => {
    test('コメントと改行を越える範囲を読み取り方ごとに区別する', () => {
      const state = createParseState(Lexer.tokenize(' \t# comment\n echo hi\n').tokens);

      expect(currentToken(skipTrivia(state, 'inline')).kind).toBe('comment');
      expect(currentToken(skipTrivia(state)).kind).toBe('newline');
      expect(currentToken(skipTrivia(state, 'continuing'))).toMatchObject({
        kind: 'word',
        value: 'echo',
      });
    });

    test('字句位置以外の解析状態を維持し、進まない場合は元の参照を返す', () => {
      const initial = createParseState(Lexer.tokenize('  echo value').tokens);
      const next = skipTrivia(initial);

      expect(next.source).toBe(initial.source);
      expect(next.nesting).toBe(initial.nesting);
      expect(next.observations).toBe(initial.observations);
      expect(skipTrivia(next)).toBe(next);
    });

    test('here-documentの本文と終了語をコメントを含める読み取り方だけが越える', () => {
      const initial = createParseState(Lexer.tokenize('cat <<EOF\nbody\nEOF\necho after\n').tokens);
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
