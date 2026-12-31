import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { analyzeEmbeddedCode } from '../../src/embeddedCode';
import { Lexer } from '../../src/zshParser/lexer';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics } from '../support/callDiagnostics';
import { embeddedFixture } from '../support/embeddedFixture';

const {
  createDiagnosticProject,
  reportFor,
  report,
  shell: { definitions, environment },
} = embeddedFixture();

/** 定義だけを書き換え、同じ呼び出し文書を以前の解析結果から再診断する。 */
function refreshDefinition(
  project: ReturnType<typeof createDiagnosticProject>,
  documentation: string,
) {
  fs.writeFileSync(fileURLToPath(project.definitionUri), documentation);

  return analyzeFixture({
    projectRoot: project.root,
    documents: [project.textDocument],
    environment,
    previous: project,
  }).diagnostics;
}

/** 予算の試験では実際に構築した呼び出し情報を解析の入力にする。 */
function embeddedAnalysisInput(project: ReturnType<typeof createDiagnosticProject>) {
  const report = reportFor(project.diagnostics.files, project.textDocument.uri);

  return {
    project: { files: project.snapshot.hydrator.files, targets: project.snapshot.targets },
    source: {
      file: report.source.file,
      calls: report.source.facts.calls,
      context: project.diagnostics.context,
    },
  };
}

describe('analyzeEmbeddedCode', () => {
  describe('定義編集と未変更文書の再診断を行う場合', () => {
    test('引数の型アノテーションの変更で未編集の呼び出しを再評価する', () => {
      const project = createDiagnosticProject(
        "run_code code='missing-command'\n",
        '# $code: text\nrun_code() { print "$code" }\n',
      );

      expect(callDiagnostics(report(project).items)).toEqual([]);
      const next = refreshDefinition(project, definitions);

      expect(callDiagnostics(reportFor(next.files, project.textDocument.uri).items)).toHaveLength(
        1,
      );
    });

    test('許可値の編集で未編集のコードを再診断する', () => {
      const project = createDiagnosticProject(
        "run_code code='call_original'\n",
        '# $code [code | \'call_original\']: commands\nrun_code() { print "$code" }\n',
      );

      const diagnostics2 = report(project).items;

      expect(callDiagnostics(diagnostics2)).toEqual([]);
      const next = refreshDefinition(project, definitions);

      expect(callDiagnostics(reportFor(next.files, project.textDocument.uri).items)).toHaveLength(
        1,
      );
    });

    test('重複した許可値を変更しても正しく再評価する', () => {
      const project = createDiagnosticProject(
        "run_code code='new_value'\n",
        "# $code [code | 'old' | 'old']: commands\nrun_code() { print \"$code\" }\n",
      );

      const diagnostics2 = report(project).items;

      expect(callDiagnostics(diagnostics2)).toHaveLength(1);
      const next = refreshDefinition(
        project,
        "# $code [code | 'old' | 'new_value']: commands\nrun_code() { print \"$code\" }\n",
      );

      expect(callDiagnostics(reportFor(next.files, project.textDocument.uri).items)).toEqual([]);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('解析結果を変更せず再利用する場合', () => {
    test('未編集のreportとfactsを再利用する', () => {
      const project = createDiagnosticProject("run_code code='missing-command'\n");

      expect(
        refreshDiagnosticSnapshot({
          snapshot: project.snapshot,
          environment,
          previous: project.diagnostics,
        }),
      ).toBe(project.diagnostics);
    });

    test('変更がなければコードを再parseしない', () => {
      const project = createDiagnosticProject("run_code code='missing-command'\n");
      const spy = vi.spyOn(Lexer, 'tokenize');

      expect(
        refreshDiagnosticSnapshot({
          snapshot: project.snapshot,
          environment,
          previous: project.diagnostics,
        }),
      ).toBe(project.diagnostics);
      expect(spy).not.toHaveBeenCalled();
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('解析予算を制限する場合', () => {
    test('入れ子の深さ上限で解析を止める', () => {
      const limits = { maxDepth: 0 };

      const project = createDiagnosticProject("run_code code='missing-command'\n");
      const spy = vi.spyOn(Lexer, 'tokenize');
      const items = analyzeEmbeddedCode({
        ...embeddedAnalysisInput(project),
        limits,
      }).diagnostics;

      expect(items).toMatchObject([{ code: 'embedded-analysis-limit' }]);
      expect(spy).not.toHaveBeenCalled();
    });

    test('解析文字数の上限で解析を止める', () => {
      const limits = { maxText: 4 };

      const project = createDiagnosticProject("run_code code='missing-command'\n");
      const spy = vi.spyOn(Lexer, 'tokenize');
      const items = analyzeEmbeddedCode({
        ...embeddedAnalysisInput(project),
        limits,
      }).diagnostics;

      expect(items).toMatchObject([{ code: 'embedded-analysis-limit' }]);
      expect(spy).not.toHaveBeenCalled();
    });

    test('一つの呼び出しの複数コード引数でも合計予算を守る', () => {
      const project = createDiagnosticProject(
        "run_code 'missing-one' 'missing-two'\n",
        '# $@ [code]: commands\nrun_code() { print "$@" }\n',
      );
      const items = analyzeEmbeddedCode({
        ...embeddedAnalysisInput(project),
        limits: { maxText: 20 },
      }).diagnostics;

      expect(items).toHaveLength(2);
      expect(items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'embedded-analysis-limit' }),
          expect.objectContaining({
            code: 'undefined-command',
            message: expect.stringMatching(/^missing-one /),
          }),
        ]),
      );
    });
  });
});
