import { describe, expect, test } from 'vitest';
import type { FileNode, WordNode } from '../../../src/zshParser/ast';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';
import { foldAst, type NodeVisit } from '../../../src/zshParser/astTraversal/fold';
import { mapAst } from '../../../src/zshParser/astTraversal/map';
import { commandFromItem, parse } from '../parser/helper';

function identity<Node>(node: Node): Node {
  return node;
}

function markTransformed<Node extends object>(node: Node): Node & { transformed: true } {
  return { ...node, transformed: true };
}

function markConfigWord(node: WordNode): WordNode {
  return node.raw === 'config.zsh' ? markTransformed(node) : node;
}

/** 共有ノードを変換する最中に同じ木を再変換し、その訪問と結果を観測する。 */
function transformSharedWord(original: FileNode, shared: WordNode) {
  const visits: WordNode[] = [];
  const nested: FileNode[] = [];
  const result = mapAst(original, {
    transform: {
      word: (node) => {
        if (node !== shared) {
          return node;
        }

        visits.push(node);
        nested.push(mapAst(original, { transform: identity }));

        return markTransformed(node);
      },
    },
  });

  return { result, visits, nested };
}

function wordWithRaw(words: readonly WordNode[], raw: string): WordNode | undefined {
  return words.find((word) => word.raw === raw);
}

function relatedCount(marker?: 'transformed') {
  return {
    initial: 0,
    reduce: (count: number, { node }: NodeVisit) => ({
      accumulator: count + (marker === undefined || marker in node ? 1 : 0),
    }),
    includeRelated: true,
  };
}

describe('mapAst', () => {
  describe('共有する構文木の参照を変換する場合', () => {
    test('変換は元ASTを保持し、semanticの共有参照も更新する', () => {
      const original = parse('source config.zsh').ast;
      const transformed = mapAst(original, {
        transform: {
          word: markConfigWord,
        },
      });
      const command = commandFromItem(transformed.syntax.body.items[0]);
      const before = commandFromItem(original.syntax.body.items[0]);

      if (
        command.kind !== 'simpleCommand' ||
        command.semantic.role !== 'source' ||
        before.kind !== 'simpleCommand'
      ) {
        throw new Error('source command required');
      }

      expect(command.syntax.arguments[0]).toBe(command.semantic.source.target);
      expect(command.syntax.arguments[0]).not.toBe(before.syntax.arguments[0]);
      expect(command.syntax.arguments[0]).toMatchObject({ transformed: true });
      expect(before.syntax.arguments[0]).not.toHaveProperty('transformed');
      expect(mapAst(original, { transform: identity })).toBe(original);
    });

    test('関連参照を一回だけ変換し、別の変換と索引を共有しない', () => {
      const original = parse('source config.zsh').ast;
      const shared = wordWithRaw(findAll(original, 'word'), 'config.zsh');

      if (!shared) {
        throw new Error('shared config word required');
      }

      const { result, visits, nested } = transformSharedWord(original, shared);

      expect(visits).toEqual([shared]);
      expect(nested).toHaveLength(1);
      expect(nested[0]).toBe(original);
      expect(wordWithRaw(findAll(result, 'word'), 'config.zsh')).toMatchObject({
        transformed: true,
      });
      expect(shared).not.toHaveProperty('transformed');
    });
  });

  describe('すべての関連辺を変換する場合', () => {
    test('コマンド・置換・文書・意味情報のすべてを再構築する', () => {
      const source = [
        '# docs',
        'helper() { print "$name" }',
        'source config.zsh',
        'local foo=bar',
        'if true; then print yes; else print no; fi',
        'for item in one two; do print "$item"; done',
        'for ((i=0; i<3; i++)); do :; done',
        'while true; do print loop; done',
        'until false; do :; done',
        'case x in x) print x;; esac',
        'repeat 3 do print ok; done',
        'select item in one two; do print "$item"; done',
        'foreach item (one two)',
        'print "$item"',
        'end',
        '{ print inner } always { print cleanup }',
        '(print inner)',
        'time ! echo $(print value) | cat <(print input) >output && print done',
      ].join('\n');
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const transformed = mapAst(result.ast, {
        transform: markTransformed,
      });
      const count = foldAst(result.ast, relatedCount());
      const changed = foldAst(transformed, relatedCount('transformed'));

      expect(changed).toBe(count);
      expect(foldAst(transformed, relatedCount())).toBe(count);
      expect(foldAst(result.ast, relatedCount('transformed'))).toBe(0);
      expect(findAll(transformed, 'functionDefinition')[0].leadingDoc?.comments[0]).toBe(
        transformed.comments[0],
      );
      expect('transformed' in result.ast).toBe(false);
    });
  });

  describe('探索範囲を制限する場合', () => {
    test('探索対象外の部分木は元の参照を保持する', () => {
      const original = parse('helper() { print inner }\nprint outer').ast;
      const definition = findAll(original, 'functionDefinition')[0];

      const mapped = mapAst(original, {
        transform: { word: markTransformed },
        shouldVisit: (node) => node !== definition,
      });

      expect(findAll(mapped, 'functionDefinition')[0]).toBe(definition);
      expect(wordWithRaw(findAll(mapped, 'word'), 'inner')).toBe(
        wordWithRaw(findAll(original, 'word'), 'inner'),
      );
      expect(wordWithRaw(findAll(mapped, 'word'), 'outer')).toMatchObject({ transformed: true });
    });
  });

  describe('不正な変換を拒否する場合', () => {
    test('変換でノード種別を変更できない', () => {
      const original = parse('print value').ast;

      expect(() =>
        mapAst(original, {
          transform: (node) => (node.kind === 'word' ? original.syntax.eof : node),
        }),
      ).toThrow('AST transformation changed a node kind');
    });
  });
});
