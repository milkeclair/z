import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { createParseState } from '../../../../src/zshParser/parser/state/create';
import { advanceState, currentToken } from '../../../../src/zshParser/parser/state/cursor';
import {
  skipInlineTrivia,
  skipLineContinuingTrivia,
  skipTrivia,
} from '../../../../src/zshParser/parser/state/trivia';

describe('trivia', () => {
  describe('構文の境界まで字句を進める場合', () => {
    test('コメントと改行を越える範囲を読み取り方ごとに区別する', () => {
      const state = createParseState(Lexer.tokenize(' \t# comment\n echo hi\n').tokens);

      expect(currentToken(skipInlineTrivia(state)).kind).toBe('comment');
      expect(currentToken(skipTrivia(state)).kind).toBe('newline');
      expect(currentToken(skipLineContinuingTrivia(state))).toMatchObject({
        kind: 'word',
        value: 'echo',
      });
    });

    test('here-documentの本文と終了語をコメントを含める読み取り方だけが越える', () => {
      const initial = createParseState(Lexer.tokenize('cat <<EOF\nbody\nEOF\necho after\n').tokens);
      const bodyIndex = initial.source.tokens.findIndex((token) => token.kind === 'hereDocBody');
      const cursor = advanceState(initial, bodyIndex);

      expect(currentToken(skipInlineTrivia(cursor)).kind).toBe('hereDocBody');
      expect(currentToken(skipLineContinuingTrivia(cursor))).toMatchObject({
        kind: 'word',
        value: 'echo',
      });
    });
  });
});
