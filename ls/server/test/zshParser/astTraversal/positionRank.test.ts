import { describe, expect, test } from 'vitest';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';
import { PositionRanking } from '../../../src/zshParser/astTraversal/positionRank';
import { Lexer } from '../../../src/zshParser/lexer';
import { Parser } from '../../../src/zshParser/parser';

describe('PositionRanking', () => {
  describe('構文が明示的に所有する位置を扱う場合', () => {
    test('グループの括弧そのものはグループ構文が所有する', () => {
      const { ast } = Parser.parse(Lexer.tokenize('{ print value; }').tokens);
      const group = findAll(ast, 'groupCommand')[0];
      const opening = group.outerSyntax.braces.open;

      expect(PositionRanking.rank({ node: group, offset: opening.start.offset })).toEqual({
        depth: 0,
        score: { owned: true, start: opening.start.offset, end: opening.end.offset },
      });
      expect(PositionRanking.rank({ node: group, offset: opening.end.offset }).score.owned).toBe(
        false,
      );
    });

    test('親と同じ物理範囲を共有する子の順位には親の所有を引き継ぐ', () => {
      const { ast } = Parser.parse(Lexer.tokenize('print value').tokens);
      const parent = {
        depth: 1,
        score: { owned: true, start: ast.range.start.offset, end: ast.range.end.offset },
      };

      expect(PositionRanking.rank({ node: ast, offset: ast.range.start.offset, parent })).toEqual({
        depth: 2,
        score: parent.score,
      });
    });
  });

  describe('複数の構文が同じ位置を含む場合', () => {
    test('所有する範囲を優先し、同じ範囲であればより深い構文を優先する', () => {
      const owned = { score: { owned: true, start: 0, end: 10 }, depth: 1 };
      const unowned = { score: { owned: false, start: 3, end: 4 }, depth: 2 };

      expect(PositionRanking.better(owned, unowned)).toBe(true);
      expect(PositionRanking.better(unowned, owned)).toBe(false);
      expect(PositionRanking.better({ ...owned, depth: 2 }, owned)).toBe(true);
    });
  });
});
