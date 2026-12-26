import { describe, expect, test } from 'vitest';
import type { AstNode } from '../../../src/zshParser/ast';
import { foldAst, type NodeVisit } from '../../../src/zshParser/astTraversal/fold';
import { parseSource } from '../../support/parseSource';
import { graphNodes } from './graphNodes';

const CountRelated = {
  initial: 0,
  reduce: (count: number) => ({ accumulator: count + 1 }),
  includeRelated: true,
};

/** 訪問情報を捨てずに、走査順をそのまま集約する。 */
function collectVisits(previous: readonly NodeVisit[], visit: NodeVisit) {
  return { accumulator: [...previous, visit] };
}

/** innerが現れたら、後続のノードを含めずに走査を終了する。 */
function stopAtInner(previous: readonly string[], { node }: NodeVisit) {
  if (node.kind !== 'word') {
    return { accumulator: previous };
  }

  const accumulator = [...previous, node.raw];

  return node.raw === 'inner' ? { accumulator, control: 'stop' as const } : { accumulator };
}

type VisitCounts = {
  readonly outer: number;
  readonly nested: number | null;
};

/** 根を訪問している最中に、同じ構文木の独立した走査を開始する。 */
function countNestedVisits(counts: VisitCounts, { node, depth }: NodeVisit) {
  return {
    accumulator: {
      outer: counts.outer + 1,
      nested: depth === 0 ? foldAst(node, CountRelated) : counts.nested,
    },
  };
}

function isConfigWord(node: AstNode): boolean {
  return node.kind === 'word' && node.raw === 'config.zsh';
}

/** 共有された引数だけは訪問対象とし、その子への走査は行わない。 */
function skipConfigChildren(nodes: readonly AstNode[], { node }: NodeVisit) {
  return {
    accumulator: [...nodes, node],
    ...(isConfigWord(node) ? { control: 'skip' as const } : {}),
  };
}

describe('foldAst', () => {
  describe('関連参照を含む構文探索を行う場合', () => {
    test('訪問したノードとその深さを同じ訪問情報として返す', () => {
      const file = parseSource('print hello').ast;

      const visits = foldAst<readonly NodeVisit[]>(file, {
        initial: [],
        reduce: collectVisits,
      });

      expect(visits[0]).toEqual({ node: file, depth: 0 });
      expect(visits[1].node).toBe(file.syntax.body);
      expect(visits[1].depth).toBe(1);
    });

    test('入れ子の途中で停止した時は外側の兄弟を訪問しない', () => {
      const file = parseSource('helper() { print inner }\nprint outer').ast;
      const words = foldAst<readonly string[]>(file, {
        initial: [],
        reduce: stopAtInner,
      });

      expect(words).toEqual(['helper', 'print', 'inner']);
    });

    test('走査中に別の走査を開始しても訪問済み参照を共有しない', () => {
      const file = parseSource('source config.zsh\n# docs\nhelper() { : }\n').ast;
      const expected = graphNodes(file).length;

      const actual = foldAst<VisitCounts>(file, {
        initial: { outer: 0, nested: null },
        reduce: countNestedVisits,
        includeRelated: true,
      });

      expect(actual).toEqual({ outer: expected, nested: expected });
    });

    test('skipした共有ノードを関連参照から再訪問しない', () => {
      const file = parseSource('source config.zsh').ast;

      const visited = foldAst<readonly AstNode[]>(file, {
        initial: [],
        reduce: skipConfigChildren,
        includeRelated: true,
      });

      expect(visited.filter(isConfigWord)).toHaveLength(1);
      expect(visited).not.toContainEqual(
        expect.objectContaining({ kind: 'stringLiteral', value: 'config.zsh' }),
      );
    });
  });
});
