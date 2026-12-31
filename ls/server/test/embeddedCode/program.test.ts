import { describe, expect, test } from 'vitest';
import { createCodeProgram } from '../../src/embeddedCode/program';
import { decodeLiteral } from '../../src/embeddedSource/literal';
import type { ListNode } from '../../src/zshParser/ast';
import { callDiagnostics } from '../support/callDiagnostics';
import { embeddedFixture } from '../support/embeddedFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { rangeFixture } from '../support/rangeFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

function argument(body: ListNode) {
  const word = requireFirstCommand(body).syntax.arguments[0];
  const source = decodeLiteral(word, 'editing');

  if (!source) {
    throw new Error('コード引数が必要です');
  }

  return { kind: 'code' as const, word, source, prefix: '' };
}

describe('createCodeProgram', () => {
  describe('元文書との位置対応を構築する場合', () => {
    test('入れ子のコードを元文書まで対応付け、親のスコープを保持する', () => {
      const content = 'run "run \'print ok\'"\n';
      const root = hydrateFixture({ file: 'root.zsh', content });
      const parent = createCodeProgram({ root, argument: argument(root.analysis.ast.syntax.body) });
      const child = createCodeProgram({
        root,
        parentProgram: parent,
        argument: argument(parent.document.parsed.analysis.ast.syntax.body),
      });
      const command = requireFirstCommand(child.document.parsed.analysis.ast.syntax.body);

      const range = child.embedding.positions.root.originalRange(command.range);

      expect(child.document.root).toBe(root);
      expect(child.embedding.parent).toBe(parent.embedding);
      expect(child.scope.parent).toBe(parent.scope);
      expect(child.depth).toBe(parent.depth + 1);
      const start = content.indexOf('print ok');

      expect(range).toEqual(rangeFixture(content, { start, end: start + 'print ok'.length }));
    });

    test('コード内の関数を元文書の位置を持つローカル定義として扱う', () => {
      const content = "\n  run 'local_function() { : }'\n";
      const root = hydrateFixture({ file: 'root.zsh', content });
      const program = createCodeProgram({
        root,
        argument: argument(root.analysis.ast.syntax.body),
      });
      const targets = program.scope.targets.get('local_function');

      expect(targets).toHaveLength(1);
      const target = targets?.[0];

      if (!target) {
        throw new Error('コード内の関数が必要です');
      }

      expect(target.location.displayPath).toBe(root.file);
      expect(target.location.isEmbedded).toBe(true);
      const start = content.indexOf('local_function');

      expect(target.location.range).toEqual(
        rangeFixture(content, { start, end: start + 'local_function'.length }),
      );
    });
  });
});

describe('createCodeProgram', () => {
  describe('未完成の引用を解析する場合', () => {
    test('外側が未完成なら内側の完結したコードも診断可能にはしない', () => {
      const root = hydrateFixture({
        file: 'root.zsh',
        content: "run \"run 'print ok'\n",
      });
      const parent = createCodeProgram({ root, argument: argument(root.analysis.ast.syntax.body) });
      const child = createCodeProgram({
        root,
        parentProgram: parent,
        argument: argument(parent.document.parsed.analysis.ast.syntax.body),
      });

      expect(parent.complete).toBe(false);
      expect(child.complete).toBe(false);
    });
  });
});

const { createDiagnosticProject, report } = embeddedFixture();

describe('analyzeEmbeddedCode', () => {
  describe('埋め込みコードの位置を原文へ対応付ける場合', () => {
    test('ANSI escapeのコマンド位置を元のescape範囲へ戻す', () => {
      const rawCommand = String.raw`\x6dissing-command`;
      const source = `${String.raw`run_code code=$'print ok\n${rawCommand}'`}\n`;
      const item = callDiagnostics(report(createDiagnosticProject(source)).items)[0];

      expect(item?.code).toBe('undefined-command');
      expect(item?.range).toEqual({
        start: { line: 0, character: source.indexOf(rawCommand) },
        end: { line: 0, character: source.indexOf(rawCommand) + rawCommand.length },
      });
    });

    test('CRLFと日本語を含む物理行の位置を保持する', () => {
      const source = "run_code code='print 日本\r\n  missing-command'\r\n";

      const project = createDiagnosticProject(source);

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)).toMatchObject([
        {
          range: { start: { line: 1, character: 2 }, end: { line: 1, character: 17 } },
        },
      ]);
    });

    test('絵文字より後の位置をUTF-16として返す', () => {
      const source = "print 😀; run_code code='missing-command'\n";

      const project = createDiagnosticProject(source);

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)[0]?.range.start.character).toBe(
        source.indexOf('missing-command'),
      );
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('入れ子のコードと構文診断を原文へ対応付ける場合', () => {
    test('入れ子のコード文字列も元のfileへ診断を返す', () => {
      const source = 'run_code code="run_code code=\'missing-command\'"\n';

      const project = createDiagnosticProject(source);

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)).toMatchObject([
        {
          code: 'undefined-command',
          range: { start: { line: 0, character: source.indexOf('missing-command') } },
        },
      ]);
    });

    test('内側の構文エラーを元の文字列内へ返す', () => {
      const source = "run_code code='if true; then print ok'\n";
      const closingQuote = source.lastIndexOf("'");
      const diagnostics = report(createDiagnosticProject(source)).items;

      expect(diagnostics).toEqual([
        {
          code: 'missingCompoundEnd',
          message: 'Expected fi',
          severity: 1,
          source: 'z-ls/parser',
          range: {
            start: { line: 0, character: closingQuote },
            end: { line: 0, character: closingQuote },
          },
        },
      ]);
    });

    test('コード内のドキュメント診断も元の位置へ返す', () => {
      const source = "run_code code='# $1 [unknown]: value\ninner() { : }'\n";

      const project = createDiagnosticProject(source);

      const diagnostics = report(project).items;

      expect(diagnostics).toMatchObject([
        { code: 'invalidParameterDoc', source: 'z-ls/documentation' },
      ]);
    });
  });
});
