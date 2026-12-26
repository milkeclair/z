import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { createWordNode } from '../../../../src/zshParser/parser/wordSyntax';

describe('createWordNode', () => {
  describe('置換を含む単語の構文を組み立てる場合', () => {
    test('単独の字句と一要素の字句列から同じ単語を構築する', () => {
      const raw = '"$name"';
      const { tokens } = Lexer.tokenize(raw);
      const word = createWordNode(tokens[0]);

      expect(word.raw).toBe(raw);
      expect(word.range).toEqual(tokens[0].range);
      expect(word.quoteKind).toBe('double');
      expect(word.parts).toContainEqual(
        expect.objectContaining({
          kind: 'variableReference',
          name: expect.objectContaining({ value: 'name' }),
        }),
      );
      expect(createWordNode(tokens.slice(0, -1))).toEqual(word);
    });

    test('連続するファイル置換を別々の部分として保持し、本体の解析は行わない', () => {
      const raw = '=(print first)=(print second)';
      const { tokens } = Lexer.tokenize(raw);
      const word = createWordNode(tokens.slice(0, -1));

      expect(word.raw).toBe(raw);
      expect(word.parts).toMatchObject([
        { kind: 'processSubstitution', direction: 'file', raw: '=(print first)', body: null },
        { kind: 'processSubstitution', direction: 'file', raw: '=(print second)', body: null },
      ]);
    });
  });
});
