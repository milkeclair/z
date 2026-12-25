import { describe, expect, test } from 'vitest';
import { findAll } from '../../../../../src/zshParser/astTraversal/findAll';
import { Lexer } from '../../../../../src/zshParser/lexer';
import { compositeWord } from '../../../../../src/zshParser/parser/word/composite/node';
import { parseSource } from '../../../../support/parseSource';

describe('compositeWord', () => {
  describe('置換を含む単語の構文を組み立てる場合', () => {
    test('連続するファイル置換を別々の部分として保持し、本体の解析は行わない', () => {
      const raw = '=(print first)=(print second)';
      const { tokens } = Lexer.tokenize(raw);
      const word = compositeWord(tokens.slice(0, -1));

      expect(word.raw).toBe(raw);
      expect(word.parts).toMatchObject([
        { kind: 'processSubstitution', direction: 'file', raw: '=(print first)', body: null },
        { kind: 'processSubstitution', direction: 'file', raw: '=(print second)', body: null },
      ]);
    });

    test('Parserの単語解析で置換の本体を構築する', () => {
      const result = parseSource('print =(print first)=(print second)');
      const substitutions = findAll(result.ast, 'processSubstitution');

      expect(result.diagnostics).toEqual([]);
      expect(substitutions).toHaveLength(2);
      expect(substitutions[0].body?.items).toHaveLength(1);
      expect(substitutions[1].body?.items).toHaveLength(1);
    });
  });
});
