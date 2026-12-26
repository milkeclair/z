import { describe, expect, test, vi } from 'vitest';
import type { AstNode, CommandNode, FileNode, GroupCommandNode } from '../../../src/zshParser/ast';
import { findAll } from '../../../src/zshParser/astTraversal/findAll';
import { foldAst, type NodeVisit } from '../../../src/zshParser/astTraversal/fold';
import { mapAst } from '../../../src/zshParser/astTraversal/map';
import { createQueryContext, locate } from '../../../src/zshParser/astTraversal/query';
import { parseSource } from '../../support/parseSource';
import { requireFirstCommand } from '../../support/requireFirstCommand';

/** コマンドを一段の group・list・listItem・sublist・pipeline で包む。 */
function wrapGroup(command: CommandNode): GroupCommandNode {
  const range = command.range;
  const pipeline = { kind: 'pipeline' as const, range, prefix: null, rest: [], first: command };
  const sublist = { kind: 'sublist' as const, range, rest: [], first: pipeline };
  const item = { kind: 'listItem' as const, range, terminator: null, sublist };

  return {
    kind: 'groupCommand',
    range,
    outerSyntax: { braces: { open: range, close: range }, postBodyRedirects: [] },
    always: null,
    body: { kind: 'list', range, items: [item] },
  };
}

function collectNode(nodes: readonly AstNode[], { node }: NodeVisit) {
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

/** 実際の構文木のコマンドを、指定した深さのgroupで包む。 */
function deeplyGroupedFile(nestingDepth: number): FileNode {
  const sample = parseSource('echo ok').ast;
  const first = sample.syntax.body.items[0];

  if (first.sublist.kind !== 'sublist') {
    throw new Error('sublist required');
  }

  const initialCommand: CommandNode = first.sublist.first.first;
  const command = Array.from({ length: nestingDepth }).reduce<CommandNode>(
    wrapGroup,
    initialCommand,
  );

  return {
    ...sample,
    syntax: {
      ...sample.syntax,
      body: {
        ...sample.syntax.body,
        items: [
          {
            ...first,
            sublist: { ...first.sublist, first: { ...first.sublist.first, first: command } },
          },
        ],
      },
    },
  };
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
      const redirects = findAll(file, 'redirect');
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
        target: findAll(file, 'functionDefinition')[0],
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

  describe('共有参照と走査範囲を制御する場合', () => {
    test('構文と関連参照を区別し、共有ノードを一回だけ訪問する', () => {
      const file = parseSource('source config.zsh\n# docs\nhelper() { print "$name" }\n').ast;
      const syntax = foldAst<readonly AstNode[]>(file, {
        initial: [],
        reduce: collectNode,
      });
      const related = foldAst<readonly AstNode[]>(file, {
        initial: [],
        reduce: collectNode,
        includeRelated: true,
      });

      expect(syntax).not.toContainEqual(expect.objectContaining({ kind: 'comment' }));
      const argument = requireFirstCommand(file.syntax.body).syntax.arguments[0];

      expect(argument.raw).toBe('config.zsh');
      expect(related).toContain(argument);
      expect(
        related.filter((node) => node.kind === 'word' && node.raw === 'config.zsh'),
      ).toHaveLength(1);
      expect(new Set(related).size).toBe(related.length);
      const definition = findAll(file, 'functionDefinition')[0];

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
