import { describe, expect, test } from 'vitest';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { hydrateZshFile } from '../../src/zshHydrator/fileHydration';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import type { ListNode } from '../../src/zshParser/ast';
import { locate } from '../../src/zshParser/astTraversal/query';
import { commentContaining } from './commentFixture';

/** 既知の構文上の位置からコマンドを取得し、索引の走査処理を検証側では使わない。 */
function commandAt(body: ListNode, index = 0) {
  const item = body.items[index]?.sublist;

  if (item?.kind !== 'sublist') {
    throw new Error('command sublist required');
  }

  return item.first.first;
}

/** 関数文書・例の中の制御コメント・実コメントが共存する解析入力。 */
function documentedFile() {
  return hydrateZshFile({
    sourceFile: '/project/sample.zsh',
    file: 'sample.zsh',
    content: [
      '# helper description',
      '# $1: file path',
      '# $verbose?: verbose mode',
      '# $@: remaining arguments',
      '# REPLY: result',
      '# return: 0|1',
      '# example:',
      '#  helper x',
      '# $2: example only',
      '# zls: ignore example',
      'helper() { echo "$1" }',
      '# zls: ignore real',
      'if true; then other() { : }; fi',
      '',
    ].join('\n'),
  });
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
      const location = locate(result.indexes.query, comments[0].range.start.offset + 2);

      expect(location).toMatchObject({ kind: 'comment', target: helper });
    });
  });
});

describe('hydrateZshFile', () => {
  describe('関数文書の引数と返却情報を付加する場合', () => {
    test('例示内のタグを実際の引数と区別し、文書の節を保持する', () => {
      const result = documentedFile();
      const documentation = documentationOf(result.indexes.definitions[0]);

      expect(documentation?.parameters).toMatchObject([
        {
          parameter: { kind: 'positional', position: 1, description: 'file path', optional: false },
        },
        {
          parameter: {
            kind: 'named',
            name: 'verbose',
            description: 'verbose mode',
            optional: true,
          },
        },
        {
          parameter: {
            kind: 'rest',
            name: '@',
            description: 'remaining arguments',
            optional: false,
          },
        },
      ]);
      expect(documentation?.sections.reply?.text).toBe('result');
      expect(documentation?.sections.returns?.text).toBe('0|1');
      expect(documentation?.sections.examples[0].text).toContain('$2: example only');
    });
  });
});

describe('hydrateZshFile', () => {
  describe('関数文書のタグと使用例を解釈する場合', () => {
    test('タブで区切った引数コメントを元の範囲とともに付加する', () => {
      const source = '#\t$1: positional\n# $name?\t:\tnamed\nhelper() { : }\n';
      const result = hydrateZshFile({ sourceFile: 'x', file: 'x', content: source });
      const documentation = documentationOf(result.indexes.definitions[0]);

      expect(result.analysis.diagnostics.documentation).toEqual([]);
      expect(documentation?.parameters).toMatchObject([
        { parameter: { kind: 'positional', position: 1, description: 'positional' } },
        { parameter: { kind: 'named', name: 'name', optional: true, description: 'named' } },
      ]);

      for (const parameter of documentation?.parameters ?? []) {
        expect(
          source.slice(
            parameter.syntax.markerRange.start.offset,
            parameter.syntax.markerRange.end.offset,
          ),
        ).toBe(parameter.parameter.kind === 'positional' ? '$1' : '$name');
      }
    });

    test('example内のインデントした見出しから節を切り替えない', () => {
      const source = [
        '# example:',
        '#   REPLY: example output',
        '#   $1: example argument',
        '#   zls: ignore example',
        'helper() { : }',
      ].join('\n');
      const result = hydrateZshFile({ sourceFile: 'x', file: 'x', content: source });
      const documentation = documentationOf(result.indexes.definitions[0]);

      expect(documentation?.parameters).toEqual([]);
      expect(documentation?.sections.reply).toBeNull();
      expect(documentation?.sections.examples[0].text).toContain('REPLY: example output');
      expect(result.analysis.ast.comments.flatMap(directivesOf)).toEqual([]);
    });
  });
});

describe('hydrateZshFile', () => {
  describe('制御コメントの開始を判別する場合', () => {
    test('例示中の制御コメントを除外し実コメントの指示だけを保持する', () => {
      const result = documentedFile();
      const comments = result.analysis.ast.comments;
      const example = commentContaining(comments, 'ignore example');
      const real = commentContaining(comments, 'ignore real');

      expect(example && directivesOf(example)).toEqual([]);
      expect(real && directivesOf(real)).toMatchObject([
        { namespace: 'zls', invocation: { command: 'ignore', arguments: [{ value: 'real' }] } },
      ]);
    });

    test('ハッシュ直後がタブでも制御コメントを読む', () => {
      const comment = '#\tzls:\tignore\trule\tother';

      const source = `${comment}\nhelper() { : }\n`;
      const result = hydrateZshFile({ sourceFile: 'x', file: 'x', content: source });
      const directives = result.analysis.ast.comments.flatMap(directivesOf);

      expect(directives).toMatchObject([
        {
          namespace: 'zls',
          invocation: {
            command: 'ignore',
            arguments: [
              { value: 'rule', raw: 'rule' },
              { value: 'other', raw: 'other' },
            ],
          },
        },
      ]);

      for (const argument of directives[0]?.invocation?.arguments ?? []) {
        expect(source.slice(argument.range.start.offset, argument.range.end.offset)).toBe(
          argument.raw,
        );
      }
    });
  });
});

describe('hydrateZshFile', () => {
  describe('名前空間の区切りを読む場合', () => {
    test('namespace直後がタブでも制御コメントを読む', () => {
      const comment = '# zls:\tignore\trule\tother';

      const source = `${comment}\nhelper() { : }\n`;
      const result = hydrateZshFile({ sourceFile: 'x', file: 'x', content: source });
      const directives = result.analysis.ast.comments.flatMap(directivesOf);

      expect(directives).toMatchObject([
        {
          namespace: 'zls',
          invocation: {
            command: 'ignore',
            arguments: [
              { value: 'rule', raw: 'rule' },
              { value: 'other', raw: 'other' },
            ],
          },
        },
      ]);

      for (const argument of directives[0]?.invocation?.arguments ?? []) {
        expect(source.slice(argument.range.start.offset, argument.range.end.offset)).toBe(
          argument.raw,
        );
      }
    });
  });
});

describe('hydrateZshFile', () => {
  describe('独自の名前空間を登録する場合', () => {
    test('登録したnamespaceだけを実コメントから解釈する', () => {
      const result = hydrateZshFile({
        sourceFile: 'x',
        file: 'x',
        content: 'echo "# custom: ignore string"\n# prose custom: ignore\n# custom: ignore rule\n',
        options: { directiveNamespaces: ['custom'] },
      });

      expect(result.analysis.ast.comments.flatMap(directivesOf)).toMatchObject([
        { namespace: 'custom', invocation: { command: 'ignore', arguments: [{ value: 'rule' }] } },
      ]);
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
