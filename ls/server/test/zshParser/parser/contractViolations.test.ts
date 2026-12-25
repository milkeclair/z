import { describe, expect, test } from 'vitest';
import { mapAst } from '../../../src/zshParser/astTraversal/map';
import { Lexer } from '../../../src/zshParser/lexer';
import { Parser } from '../../../src/zshParser/parser';
import { astContractViolations } from './contractViolations';

function parseSource(source: string) {
  const { ast, tokens } = Parser.parse(Lexer.tokenize(source).tokens);

  return { ast, tokens, source };
}

describe('astContractViolations', () => {
  describe('構文木の契約を検証する場合', () => {
    test('既知のraw破損とword parts欠落を検出する', () => {
      const source = 'echo value';
      const parsed = parseSource(source);
      const rawBroken = mapAst(parsed.ast, {
        transform: { word: (node) => ({ ...node, raw: `${node.raw}broken` }) },
      });

      expect(astContractViolations({ ...parsed, ast: rawBroken })).toContain('rawRange:word');
      const partsBroken = mapAst(parsed.ast, {
        transform: { word: (node) => ({ ...node, parts: [] }) },
      });

      expect(astContractViolations({ ...parsed, ast: partsBroken })).toContain('wordParts');
    });

    test('既知の座標・token欠落を検出する', () => {
      const source = 'echo value\r\n';
      const parsed = parseSource(source);
      const broken = {
        ...parsed.ast,
        range: { ...parsed.ast.range, end: { offset: source.length + 1, line: 1, character: 0 } },
      };

      expect(astContractViolations({ ...parsed, ast: broken })).toContain('nodeRange:file');
      expect(astContractViolations({ ...parsed, tokens: parsed.tokens.slice(1) })).toContain(
        'tokenCoverage',
      );
      expect(astContractViolations(parsed)).toEqual([]);
    });

    test('原文内のoffsetが正しくても異なる行や文字位置を検出する', () => {
      const source = 'echo value\r\n';
      const parsed = parseSource(source);
      const wrongLine = {
        ...parsed.ast,
        range: { ...parsed.ast.range, end: { ...parsed.ast.range.end, line: 0 } },
      };
      const wrongCharacter = {
        ...parsed.ast,
        range: { ...parsed.ast.range, end: { ...parsed.ast.range.end, character: 1 } },
      };

      expect(astContractViolations({ ...parsed, ast: wrongLine })).toContain('nodeRange:file');
      expect(astContractViolations({ ...parsed, ast: wrongCharacter })).toContain('nodeRange:file');
    });

    test('既知のunsupported構文のunknownも検出する', () => {
      const source = '}';
      const parsed = parseSource(source);

      expect(astContractViolations(parsed)).toContain('unknown');
    });
  });
});
