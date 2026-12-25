import { describe, expect, test } from 'vitest';
import type { AstNode } from '../../../src/zshParser/ast';
import { foldAst } from '../../../src/zshParser/astTraversal/fold';
import { parse } from '../parser/helper';

describe('foldAst', () => {
  describe('関連参照を含む構文探索を行う場合', () => {
    test('訪問したノードとその深さを同じ訪問情報として返す', () => {
      const file = parse('print hello').ast;

      const visits = foldAst<readonly { readonly node: AstNode; readonly depth: number }[]>(file, {
        initial: [],
        reduce: (previous, { node, depth }) => ({
          accumulator: [...previous, { node, depth }],
        }),
      });

      expect(visits[0]).toEqual({ node: file, depth: 0 });
      expect(visits.find(({ node }) => node === file.body)?.depth).toBe(1);
    });

    test('入れ子の途中で停止した時は外側の兄弟を訪問しない', () => {
      const file = parse('helper() { print inner }\nprint outer').ast;
      const words = foldAst<readonly string[]>(file, {
        initial: [],
        reduce: (previous, visit) => {
          if (visit.node.kind !== 'word') {
            return { accumulator: previous };
          }

          const accumulator = [...previous, visit.node.raw];

          return visit.node.raw === 'inner' ? { accumulator, control: 'stop' } : { accumulator };
        },
      });

      expect(words).toEqual(['helper', 'print', 'inner']);
    });

    test('走査中に別の走査を開始しても訪問済み参照を共有しない', () => {
      const file = parse('source config.zsh\n# docs\nhelper() { : }\n').ast;
      const expected = foldAst(file, {
        initial: 0,
        reduce: (count) => ({ accumulator: count + 1 }),
        includeRelated: true,
      });

      const actual = foldAst<{ readonly outer: number; readonly nested: number | null }>(file, {
        initial: { outer: 0, nested: null },
        reduce: (counts, { node }) => ({
          accumulator: {
            outer: counts.outer + 1,
            nested:
              node === file
                ? foldAst(file, {
                    initial: 0,
                    reduce: (total) => ({ accumulator: total + 1 }),
                    includeRelated: true,
                  })
                : counts.nested,
          },
        }),
        includeRelated: true,
      });

      expect(actual).toEqual({ outer: expected, nested: expected });
    });

    test('skipした共有ノードを関連参照から再訪問しない', () => {
      const file = parse('source config.zsh').ast;

      const visited = foldAst<readonly AstNode[]>(file, {
        initial: [],
        reduce: (nodes, { node }) => ({
          accumulator: [...nodes, node],
          ...(node.kind === 'word' && node.raw === 'config.zsh' ? { control: 'skip' } : {}),
        }),
        includeRelated: true,
      });

      expect(
        visited.filter((node) => node.kind === 'word' && node.raw === 'config.zsh'),
      ).toHaveLength(1);
      expect(
        visited.some((node) => node.kind === 'stringLiteral' && node.value === 'config.zsh'),
      ).toBe(false);
    });
  });
});
