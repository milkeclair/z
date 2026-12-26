import { describe, expect, test, vi } from 'vitest';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';
import { foldAst, type NodeVisit } from '../../../src/zshParser/astTraversal/fold';
import { mapAst } from '../../../src/zshParser/astTraversal/map';
import { createQueryContext, locate } from '../../../src/zshParser/astTraversal/query';
import { parseSource } from '../../support/parseSource';
import { requireFirstCommand } from '../../support/requireFirstCommand';
import { commandFromItem } from '../parser/helper';
import { deeplyGroupedFile } from './deeplyGroupedFile';
import { graphNodes } from './graphNodes';

function collectNode(nodes: readonly NodeVisit['node'][], { node }: NodeVisit) {
  return { accumulator: [...nodes, node] };
}

/** 関数定義の子に立ち入らず、残る単語を出現順に集約する。 */
function collectOutsideFunctions(words: readonly string[], { node }: NodeVisit) {
  if (node.kind === 'functionDefinition') {
    return { accumulator: words, control: 'skip' as const };
  }

  return { accumulator: node.kind === 'word' ? [...words, node.raw] : words };
}

function stopImmediately(count: number) {
  return { accumulator: count + 1, control: 'stop' as const };
}

describe('AST traversal', () => {
  describe('構文木を探索する場合', () => {
    test('heredocのrangeが重なる後続コマンドを検索する', () => {
      const source = 'cat <<EOF; [[ -n x ]]\nbody\nEOF\n';
      const query = createQueryContext(parseSource(source).ast);

      expect(locate(query, source.indexOf('-n'))).toMatchObject({
        kind: 'syntax',
        node: { kind: 'opaqueCommand' },
      });
    });

    test('複数heredocの演算子とそれぞれの終端の所有者を検索する', () => {
      const source = 'cat <<A <<B\none\nA\ntwo\nB\n';
      const file = parseSource(source).ast;
      const redirects = requireFirstCommand(file.syntax.body).syntax.redirects;
      const query = createQueryContext(file);

      expect(locate(query, source.indexOf('<<B'))?.node).toBe(redirects[1]);
      expect(locate(query, source.indexOf('\nA\n') + 1)?.node).toBe(redirects[0]);
      expect(locate(query, source.indexOf('\nB\n') + 1)?.node).toBe(redirects[1]);
    });

    test('leading doc、構文の最深ノード、EOFを検索する', () => {
      const source = '# docs\nhelper() { print "$name" }\n';
      const file = parseSource(source).ast;
      const query = createQueryContext(file);

      expect(locate(query, 2)).toMatchObject({
        kind: 'comment',
        node: file.comments[0],
        target: commandFromItem(file.syntax.body.items[0]),
      });
      const location = locate(query, source.indexOf('name') + 1);

      expect(location).toMatchObject({
        kind: 'syntax',
        node: { kind: 'variableName', value: 'name' },
      });

      if (location?.kind !== 'syntax') {
        throw new Error('syntax location required');
      }

      expect(location.path[0]).toBe(file);
      expect(location.path.at(-1)).toBe(location.node);
      expect(locate(query, source.length)).toMatchObject({ kind: 'syntax', node: file.syntax.eof });
      expect(locate(query, -1)).toBeNull();
      expect(locate(query, source.length + 1)).toBeNull();
    });
  });
});

describe('AST traversal', () => {
  describe('共有参照と走査範囲を制御する場合', () => {
    test('構文と関連参照を区別し、共有ノードを一回だけ訪問する', () => {
      const file = parseSource('source config.zsh\n# docs\nhelper() { print "$name" }\n').ast;
      const syntax = foldAst<readonly NodeVisit['node'][]>(file, {
        initial: [],
        reduce: collectNode,
      });
      const related = foldAst<readonly NodeVisit['node'][]>(file, {
        initial: [],
        reduce: collectNode,
        includeRelated: true,
      });

      expect(syntax).not.toContainEqual(expect.objectContaining({ kind: 'comment' }));
      const command = requireFirstCommand(file.syntax.body);
      const argument = command.syntax.arguments[0];

      if (command.semantic.role !== 'source') {
        throw new Error('source command required');
      }

      expect(command.semantic.source.target).toBe(argument);

      expect(argument.raw).toBe('config.zsh');
      expect(related).toContain(argument);
      expect(new Set(related)).toEqual(new Set(graphNodes(file)));
      expect(new Set(related).size).toBe(related.length);
      const definition = commandFromItem(file.syntax.body.items[1]);

      if (definition.kind !== 'functionDefinition') {
        throw new Error('function definition required');
      }

      expect(definition.leadingDoc?.comments[0]).toBe(file.comments[0]);
      expect(related).toContain(file.comments[0]);
    });

    test('skipとstopで探索範囲を制御する', () => {
      const file = parseSource('helper() { print inner }\nprint outer\n').ast;
      const observed = foldAst<readonly string[]>(file, {
        initial: [],
        reduce: collectOutsideFunctions,
      });

      expect(observed).toEqual(['print', 'outer']);
      const stop = vi.fn(stopImmediately);
      const visited = foldAst(file, { initial: 0, reduce: stop });

      expect(visited).toBe(1);
      expect(stop).toHaveBeenCalledTimes(1);
    });
  });
});

describe('AST traversal', () => {
  describe('深い構文木の走査を行う場合', () => {
    test('1万段のASTでwalk、map、位置検索をスタックに依存せず実行する', () => {
      const nestingDepth = 10000;
      const file = deeplyGroupedFile(nestingDepth);

      expect(findAll(file, 'groupCommand')).toHaveLength(nestingDepth);
      expect(mapAst(file, { transform: {} })).toBe(file);
      const location = locate(createQueryContext(file), 1);

      if (location?.kind !== 'syntax') {
        throw new Error('syntax location required');
      }

      const nodesPerGroup = 5;

      expect(location.path.length).toBeGreaterThan(nestingDepth * nodesPerGroup);
    });
  });
});
