import { describe, expect, test, vi } from 'vitest';
import * as directive from '../../src/zshHydrator/directive';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import * as mapping from '../../src/zshParser/astTraversal/map';
import { parseSource } from '../support/parseSource';

/** 制御コメントに格納された名前空間・指示・引数をAST上で直接検証する。 */
function expectIgnoreDirective(
  comment: unknown,
  { value, namespace = 'zls' }: { readonly value: string; readonly namespace?: string },
): void {
  expect(comment).toMatchObject({
    hydration: {
      kind: 'controlComment',
      directives: [{ namespace, invocation: { command: 'ignore', arguments: [{ value }] } }],
    },
  });
}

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
});

describe('hydrateAst', () => {
  describe('関数ドキュメントがなく制御コメントだけがある場合', () => {
    test('指定した名前空間の制御コメントを付加する', () => {
      const source = 'print ok # custom: ignore rule\n';
      const { ast } = parseSource(source);

      const hydrated = hydrateAst({ ast, source, options: { directiveNamespaces: ['custom'] } });

      expectIgnoreDirective(hydrated.comments[0], { value: 'rule', namespace: 'custom' });
      expect(ast.comments[0]).not.toHaveProperty('hydration');
    });

    test('制御コメントの識別とASTへの付加で同じコメントを解析し直さない', () => {
      const source = 'print ok # zls: ignore rule\n';
      const { ast } = parseSource(source);
      const parseDirective = vi.spyOn(directive, 'parseDirective');

      try {
        const hydrated = hydrateAst({ ast, source });

        expectIgnoreDirective(hydrated.comments[0], { value: 'rule' });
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

      expect(updated.comments[0]).not.toHaveProperty('hydration');
      expectIgnoreDirective(hydrated.comments[0], { value: 'rule' });
    });
  });
});

describe('hydrateAst', () => {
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
      expect(block).toMatchObject({
        hydration: {
          kind: 'functionDocumentation',
          sections: { description: [{ text: 'description' }] },
          parameters: [{ parameter: { kind: 'positional', position: 1, description: 'path' } }],
        },
      });
      expect(block).not.toHaveProperty('hydration.raw');
      expect(block).not.toHaveProperty('hydration.range');
    });
  });
});

describe('hydrateAst', () => {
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
      const sourceItem = hydrated.syntax.body.items[1].sublist;
      const sourceCommand = sourceItem.kind === 'sublist' ? sourceItem.first.first : null;

      expect(definition.leadingDoc).toMatchObject({
        hydration: {
          kind: 'functionDocumentation',
          sections: { description: [{ text: 'inner function' }] },
        },
      });
      expect(definition.leadingDoc?.comments[1]).toBe(hydrated.comments[1]);
      expectIgnoreDirective(hydrated.comments[1], { value: 'rule' });
      expectIgnoreDirective(hydrated.comments[2], { value: 'after' });

      if (sourceCommand?.kind !== 'simpleCommand' || sourceCommand.semantic.role !== 'source') {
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
      expect(definition.leadingDoc).toMatchObject({
        hydration: {
          kind: 'functionDocumentation',
          sections: { description: [{ text: 'inner function' }] },
        },
      });
      expect(definition.leadingDoc?.comments[0]).toBe(hydrated.comments[0]);
    });
  });
});
