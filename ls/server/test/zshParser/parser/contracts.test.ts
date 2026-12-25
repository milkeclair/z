import { describe, expect, test } from 'vitest';
import { mapAst } from '../../../src/zshParser/astTraversal/map';
import { Lexer } from '../../../src/zshParser/lexer';
import { Parser } from '../../../src/zshParser/parser';
import { astContractViolations } from './contracts';

describe('astContractViolations', () => {
  describe('構文木の契約を検証する場合', () => {
    test('既知のraw破損とword parts欠落を検出する', () => {
      const source = 'echo value';
      const parsed = Parser.parse(Lexer.tokenize(source).tokens);
      const rawBroken = mapAst(parsed.ast, {
        transform: (node) => (node.kind === 'word' ? { ...node, raw: `${node.raw}broken` } : node),
      });

      expect(astContractViolations(rawBroken, parsed.tokens, source)).toContain('rawRange:word');
      const partsBroken = mapAst(parsed.ast, {
        transform: (node) => (node.kind === 'word' ? { ...node, parts: [] } : node),
      });

      expect(astContractViolations(partsBroken, parsed.tokens, source)).toContain('wordParts');
    });

    test('既知の座標・token欠落を検出する', () => {
      const source = 'echo value\r\n';
      const parsed = Parser.parse(Lexer.tokenize(source).tokens);
      const broken = {
        ...parsed.ast,
        range: { ...parsed.ast.range, end: { offset: source.length + 1, line: 1, character: 0 } },
      };

      expect(astContractViolations(broken, parsed.tokens, source)).toContain('nodeRange:file');
      expect(astContractViolations(parsed.ast, parsed.tokens.slice(1), source)).toContain(
        'tokenCoverage',
      );
      expect(astContractViolations(parsed.ast, parsed.tokens, source)).toEqual([]);
    });

    test('原文内のoffsetが正しくても異なる行や文字位置を検出する', () => {
      const source = 'echo value\r\n';
      const parsed = Parser.parse(Lexer.tokenize(source).tokens);
      const wrongLine = {
        ...parsed.ast,
        range: { ...parsed.ast.range, end: { ...parsed.ast.range.end, line: 0 } },
      };
      const wrongCharacter = {
        ...parsed.ast,
        range: { ...parsed.ast.range, end: { ...parsed.ast.range.end, character: 1 } },
      };

      expect(astContractViolations(wrongLine, parsed.tokens, source)).toContain('nodeRange:file');
      expect(astContractViolations(wrongCharacter, parsed.tokens, source)).toContain(
        'nodeRange:file',
      );
    });

    test('既知のunsupported構文のunknownも検出する', () => {
      const source = '}';
      const parsed = Parser.parse(Lexer.tokenize(source).tokens);

      expect(astContractViolations(parsed.ast, parsed.tokens, source)).toContain('unknown');
    });
  });
});
