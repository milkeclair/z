import { describe, expect, test, vi } from 'vitest';
import * as directive from '../../src/zshHydrator/directive';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import * as mapping from '../../src/zshParser/astTraversal/map';
import { parseSource } from '../support/parseSource';

describe('hydrateAst', () => {
  describe('付加する情報がない場合', () => {
    test('AST全体の変換を省き、元の参照を返す', () => {
      const source = 'print ok # 通常のコメント\n';
      const { ast } = parseSource(source);
      const mapAst = vi.spyOn(mapping, 'mapAst');

      try {
        const hydrated = hydrateAst({ ast, source });

        expect(hydrated).toBe(ast);
        expect(mapAst).not.toHaveBeenCalled();
      } finally {
        mapAst.mockRestore();
      }
    });
  });

  describe('関数ドキュメントがなく制御コメントだけがある場合', () => {
    test('指定した名前空間の制御コメントを付加する', () => {
      const source = 'print ok # custom: ignore rule\n';
      const { ast } = parseSource(source);

      const hydrated = hydrateAst({ ast, source, options: { directiveNamespaces: ['custom'] } });

      expect(directivesOf(hydrated.comments[0])).toMatchObject([
        { namespace: 'custom', invocation: { command: 'ignore', arguments: [{ value: 'rule' }] } },
      ]);
      expect(directivesOf(ast.comments[0])).toEqual([]);
    });

    test('制御コメントの識別とASTへの付加で同じコメントを解析し直さない', () => {
      const source = 'print ok # zls: ignore rule\n';
      const { ast } = parseSource(source);
      const parseDirective = vi.spyOn(directive, 'parseDirective');

      try {
        const hydrated = hydrateAst({ ast, source });

        expect(directivesOf(hydrated.comments[0])).toMatchObject([
          { invocation: { command: 'ignore', arguments: [{ value: 'rule' }] } },
        ]);
        expect(parseDirective).toHaveBeenCalledTimes(1);
      } finally {
        parseDirective.mockRestore();
      }
    });

    test('名前空間の設定変更で古い制御情報を取り除く', () => {
      const source = 'print ok # zls: ignore rule\n';
      const { ast } = parseSource(source);
      const hydrated = hydrateAst({ ast, source });

      const updated = hydrateAst({
        ast: hydrated,
        source,
        options: { directiveNamespaces: ['custom'] },
      });

      expect(directivesOf(updated.comments[0])).toEqual([]);
      expect(directivesOf(hydrated.comments[0])).toHaveLength(1);
    });
  });

  describe('文書の原文と解釈結果を区別する場合', () => {
    test('原文範囲とコメントは構文ノードが保持し、付加情報へ複製しない', () => {
      const documentationSource = '# description\r\n# $1: path';
      const source = `${documentationSource}\r\nhelper() { : }\n`;
      const { ast } = parseSource(source);
      const original = findAll(ast, 'functionDefinition')[0].leadingDoc;

      const hydrated = hydrateAst({ ast, source });
      const definition = findAll(hydrated, 'functionDefinition')[0];
      const block = definition.leadingDoc;

      if (!block || !original) {
        throw new Error('documentation block required');
      }

      expect(block.range).toBe(original.range);
      expect(block.comments).toBe(original.comments);
      expect(source.slice(block.range.start.offset, block.range.end.offset)).toBe(
        documentationSource,
      );
      const documentation = documentationOf(definition);

      expect(documentation).toMatchObject({
        kind: 'functionDocumentation',
        sections: { description: [{ text: 'description' }] },
        parameters: [{ parameter: { kind: 'positional', position: 1, description: 'path' } }],
      });
      expect(documentation).not.toHaveProperty('raw');
      expect(documentation).not.toHaveProperty('range');
    });
  });

  describe('関数ドキュメントと他の構文が混在する場合', () => {
    test('置換の中の関数へ文書を付加し、制御コメントの参照を共有する', () => {
      const source = [
        'print before',
        'source $(',
        '  # inner function',
        '  # zls: ignore rule',
        '  inner() { : }',
        ')',
        'print after # zls: ignore after',
        '',
      ].join('\n');
      const { ast } = parseSource(source);

      const hydrated = hydrateAst({ ast, source });
      const definition = findAll(hydrated, 'functionDefinition')[0];
      const sourceCommand = findAll(hydrated, 'simpleCommand').find(
        (command) => command.semantic.role === 'source',
      );

      expect(documentationOf(definition)?.sections.description).toMatchObject([
        { text: 'inner function' },
      ]);
      expect(definition.leadingDoc?.comments[1]).toBe(hydrated.comments[1]);
      expect(directivesOf(hydrated.comments[1])).toMatchObject([
        { invocation: { command: 'ignore', arguments: [{ value: 'rule' }] } },
      ]);
      expect(directivesOf(hydrated.comments[2])).toMatchObject([
        { invocation: { command: 'ignore', arguments: [{ value: 'after' }] } },
      ]);

      if (sourceCommand?.semantic.role !== 'source') {
        throw new Error('sourceコマンドが必要です');
      }

      expect(sourceCommand.semantic.source.target).toBe(sourceCommand.syntax.arguments[0]);
      expect(hydrated.syntax.body.items[0]).toBe(ast.syntax.body.items[0]);
      expect(hydrated.syntax.body.items[2]).toBe(ast.syntax.body.items[2]);
    });

    test('閉じ括弧のない関数本体でも文書を付加する', () => {
      const source = 'if true; then\n  # inner function\n  inner() {\n';
      const { ast, diagnostics } = parseSource(source);

      const hydrated = hydrateAst({ ast, source });
      const definition = findAll(hydrated, 'functionDefinition')[0];

      expect(diagnostics.length).toBeGreaterThan(0);
      expect(documentationOf(definition)?.sections.description).toMatchObject([
        { text: 'inner function' },
      ]);
      expect(definition.leadingDoc?.comments[0]).toBe(hydrated.comments[0]);
    });
  });
});
