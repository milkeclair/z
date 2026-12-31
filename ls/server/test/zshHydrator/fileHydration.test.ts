import { describe, expect, test } from 'vitest';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { hydrateZshFile } from '../../src/zshHydrator/fileHydration';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import type { ListNode } from '../../src/zshParser/ast';
import { documentedFile } from './documentedFile';

/** 既知の構文上の位置からコマンドを取得し、索引の走査処理を検証側では使わない。 */
function commandAt(body: ListNode, index = 0) {
  const item = body.items[index]?.sublist;

  if (item?.kind !== 'sublist') {
    throw new Error('command sublist required');
  }

  return item.first.first;
}

describe('hydrateZshFile', () => {
  describe('関数定義と付加後のASTが同じノードを参照する場合', () => {
    test('複数名の宣言も同じ一つの関数定義として保持する', () => {
      const source = 'function -T first second () { : }\n';
      const result = hydrateZshFile({ sourceFile: 'x', file: 'x', content: source });

      expect(result.indexes.definitions).toHaveLength(1);
      expect(result.indexes.definitions[0].syntax.header.names).toMatchObject([
        { raw: 'first' },
        { raw: 'second' },
      ]);
      expect(result.indexes.definitions[0]).toBe(commandAt(result.analysis.ast.syntax.body));
    });

    test('全関数名の定義を同じASTへの参照として保持する', () => {
      const result = documentedFile();

      expect(result.analysis.diagnostics.lexer).toEqual([]);
      expect(result.analysis.diagnostics.parser).toEqual([]);
      expect(result.analysis.diagnostics.documentation).toEqual([]);
      const body = result.analysis.ast.syntax.body;
      const helper = commandAt(body);
      const conditional = commandAt(body, 1);

      if (helper.kind !== 'functionDefinition' || conditional.kind !== 'ifCommand') {
        throw new Error('helper and if command required');
      }

      const nested = commandAt(conditional.branches[0].body);

      expect(result.indexes.definitions).toMatchObject([
        { syntax: { header: { names: [{ raw: 'helper' }] } } },
        { syntax: { header: { names: [{ raw: 'other' }] } } },
      ]);
      expect(result.indexes.definitions[0]).toBe(helper);
      expect(result.indexes.definitions[1]).toBe(nested);
      const comments = result.analysis.ast.comments;
      const first = helper.leadingDoc?.comments[0];

      expect(first).toBe(comments[0]);
      const location = result.indexes.query.locate(comments[0].range.start.offset + 2);

      expect(location).toMatchObject({ kind: 'comment', target: helper });
    });
  });
});

describe('hydrateZshFile', () => {
  describe('構文診断と文書の付加情報を区別する場合', () => {
    test('制御コメントを付加しても構文診断を抑制しない', () => {
      const result = hydrateZshFile({
        sourceFile: 'x',
        file: 'x',
        content: 'helper() { # zls: ignore\n',
      });

      expect(result.analysis.diagnostics.parser).toMatchObject([{ kind: 'missingClosingBrace' }]);
      expect(result.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
    });

    test('文書の不完全な引数タグは構文診断と区別する', () => {
      const result = hydrateZshFile({
        sourceFile: 'x',
        file: 'x',
        content: '# $name? missing colon\nhelper() { : }\n',
      });

      expect(result.analysis.diagnostics.parser).toEqual([]);
      expect(result.analysis.diagnostics.documentation).toMatchObject([
        { kind: 'invalidParameterDoc' },
      ]);
    });
  });
});

describe('hydrateZshFile', () => {
  describe('同じASTへ再度情報を付加する場合', () => {
    test('再ハイドレーションで付加情報を重複させず入力ASTを変更しない', () => {
      const source = '# $1: value\nhelper() { : } # zls: ignore\n';
      const result = hydrateZshFile({ sourceFile: 'x', file: 'x', content: source });
      const again = hydrateAst({ ast: result.analysis.ast, source });

      const definition = commandAt(again.syntax.body);

      if (definition.kind !== 'functionDefinition') {
        throw new Error('function definition required');
      }

      expect(documentationOf(definition)?.parameters).toHaveLength(1);
      expect(again).toEqual(result.analysis.ast);
      const configured = hydrateAst({
        ast: result.analysis.ast,
        source,
        options: { directiveNamespaces: ['custom'] },
      });

      expect(configured.comments.flatMap(directivesOf)).toEqual([]);
      expect(result.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
    });
  });
});
