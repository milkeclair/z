import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../../src/zshParser/lexer';
import { readWordTokens } from '../../../../../src/zshParser/parser/word/composite/token';
import { indexTokenText } from '../../../../../src/zshParser/source/tokenTextIndex';
import { reconstructedSource } from '../../../../support/reconstructedSource';

describe('readWordTokens', () => {
  describe('隣接する複合単語を読む場合', () => {
    test('複数の展開とプロセス置換の元字句を同じ順序で保持する', () => {
      const raw = 'start$(print x)${y}<(print z)end';
      const { tokens } = Lexer.tokenize(`${raw} tail`);
      const result = readWordTokens({
        source: { tokens, tokenText: indexTokenText(tokens) },
        index: 0,
      });

      expect(reconstructedSource(result.tokens)).toBe(raw);
      expect(result.tokens).toEqual(tokens.slice(0, result.nextIndex));
      expect(result.tokens[0]).toBe(tokens[0]);
      expect(tokens[result.nextIndex].kind).toBe('whitespace');
    });

    test('閉じ括弧がなければ直前の単語で区切る', () => {
      const { tokens } = Lexer.tokenize('foo(\nprint next');
      const result = readWordTokens({
        source: { tokens, tokenText: indexTokenText(tokens) },
        index: 0,
      });

      expect(result.tokens).toEqual([tokens[0]]);
      expect(tokens[result.nextIndex].value).toBe('(');
    });
  });
});
