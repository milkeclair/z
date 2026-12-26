import { describe, expect, test } from 'vitest';
import type { FileNode, WordNode } from '../../../src/zshParser/ast';
import { mapAst } from '../../../src/zshParser/astTraversal/map';
import { parseSource } from '../../support/parseSource';
import { requireFirstCommand } from '../../support/requireFirstCommand';
import { commandFromItem, simpleCommandFromItem } from '../parser/helper';
import { graphNodes } from './graphNodes';

function identity<Node>(node: Node): Node {
  return node;
}

function markTransformed<Node extends object>(node: Node): Node & { transformed: true } {
  return { ...node, transformed: true };
}

function hasMarker(node: object): boolean {
  return 'transformed' in node;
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

function firstDefinition(file: Pick<FileNode, 'syntax'>) {
  const command = commandFromItem(file.syntax.body.items[0]);

  if (command.kind !== 'functionDefinition') {
    throw new Error('function definition required');
  }

  return command;
}

function definitionArgument(file: Pick<FileNode, 'syntax'>): WordNode {
  const { body } = firstDefinition(file).syntax;

  if (body.kind !== 'groupCommand') {
    throw new Error('group body required');
  }

  return requireFirstCommand(body.body).syntax.arguments[0];
}

/** 探索境界の外側で呼ばれた変換を記録する。 */
function mapOutsideDefinition(original: FileNode, definition: ReturnType<typeof firstDefinition>) {
  const visits: WordNode[] = [];
  const mapped = mapAst(original, {
    transform: {
      word: (word): WordNode => {
        visits.push(word);

        return markTransformed(word);
      },
    },
    shouldVisit: (node) => node !== definition,
  });

  return { mapped, visits };
}

describe('mapAst', () => {
  describe('共有する構文木の参照を変換する場合', () => {
    test('変換は元ASTを保持し、semanticの共有参照も更新する', () => {
      const original = parseSource('source config.zsh').ast;
      const transformed = mapAst(original, {
        transform: {
          word: markConfigWord,
        },
      });
      const command = requireFirstCommand(transformed.syntax.body);
      const before = requireFirstCommand(original.syntax.body);

      if (command.semantic.role !== 'source') {
        throw new Error('source command required');
      }

      expect(command.syntax.arguments[0]).toBe(command.semantic.source.target);
      expect(command.syntax.arguments[0]).not.toBe(before.syntax.arguments[0]);
      expect(command.syntax.arguments[0]).toMatchObject({ transformed: true });
      expect(before.syntax.arguments[0]).not.toHaveProperty('transformed');
      expect(mapAst(original, { transform: identity })).toBe(original);
    });

    test('関連参照を一回だけ変換し、別の変換と索引を共有しない', () => {
      const original = parseSource('source config.zsh').ast;
      const shared = requireFirstCommand(original.syntax.body).syntax.arguments[0];

      if (!shared) {
        throw new Error('shared config word required');
      }

      const { result, visits, nested } = transformSharedWord(original, shared);

      expect(visits).toEqual([shared]);
      expect(nested).toHaveLength(1);
      expect(nested[0]).toBe(original);
      expect(requireFirstCommand(result.syntax.body).syntax.arguments[0]).toMatchObject({
        transformed: true,
      });
      expect(shared).not.toHaveProperty('transformed');
    });
  });
});

describe('mapAst', () => {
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
      const result = parseSource(source);

      expect(result.diagnostics).toEqual([]);
      const transformed = mapAst(result.ast, {
        transform: markTransformed,
      });
      const before = graphNodes(result.ast);
      const after = graphNodes(transformed);

      expect(before.some(hasMarker)).toBe(false);
      expect(after).toHaveLength(before.length);
      expect(after.every(hasMarker)).toBe(true);
      expect(firstDefinition(transformed).leadingDoc?.comments[0]).toBe(transformed.comments[0]);
      expect('transformed' in result.ast).toBe(false);
    });
  });
});

describe('mapAst', () => {
  describe('探索範囲を制限する場合', () => {
    test('探索対象外の部分木は元の参照を保持する', () => {
      const original = parseSource('helper() { print inner }\nprint outer').ast;
      const definition = firstDefinition(original);

      const { mapped, visits } = mapOutsideDefinition(original, definition);
      const outer = simpleCommandFromItem(original.syntax.body.items[1]);

      expect(visits).toEqual([outer.syntax.commandName?.word, outer.syntax.arguments[0]]);

      expect(firstDefinition(mapped)).toBe(definition);
      expect(definitionArgument(mapped)).toBe(definitionArgument(original));
      expect(simpleCommandFromItem(mapped.syntax.body.items[1]).syntax.arguments[0]).toMatchObject({
        raw: 'outer',
        transformed: true,
      });
    });
  });

  describe('不正な変換を拒否する場合', () => {
    test('変換でノード種別を変更できない', () => {
      const original = parseSource('print value').ast;

      expect(() =>
        mapAst(original, {
          transform: (node) => (node.kind === 'word' ? original.syntax.eof : node),
        }),
      ).toThrow('AST transformation changed a node kind');
    });
  });
});
