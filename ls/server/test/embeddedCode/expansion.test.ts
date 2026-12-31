import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics } from '../support/callDiagnostics';
import { embeddedFixture } from '../support/embeddedFixture';

const {
  createDiagnosticProject,
  reportFor,
  expectCallDiagnostics,
  report,
  shell: { definitions, environment },
} = embeddedFixture();

describe('analyzeEmbeddedCode', () => {
  describe('外側と内側のスコープを分離する場合', () => {
    test('内側の関数・alias・zmodload宣言をそのコード内だけで解決する', () => {
      const source =
        "run_code code='inner() { : }; alias local_alias=print; zmodload zsh/zselect; inner; local_alias; zselect'\ninner\n";

      const project = createDiagnosticProject(source);

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)).toMatchObject([
        { code: 'undefined-command', range: { start: { line: 1, character: 0 } } },
      ]);
    });

    test('外部文書のreceiverと内側の関数スコープを解決する', () => {
      const project = createDiagnosticProject('');
      const text = `${definitions}run_code code='missing-command'\n`;
      const document = TextDocument.create(
        pathToFileURL(path.join(path.dirname(project.root), 'outside-code.zsh')).href,
        'shellscript',
        1,
        text,
      );
      const { diagnostics: next } = analyzeFixture({
        projectRoot: project.root,
        documents: [project.textDocument, document],
        environment,
        previous: { snapshot: project.snapshot },
      });

      expect(callDiagnostics(reportFor(next.files, document.uri).items)).toMatchObject([
        { code: 'undefined-command' },
      ]);
    });

    test('内側の関数が引数契約を持つ場合も診断する', () => {
      const source = 'run_code code=\'# $1: value\ninner() { print "$1" }; inner\'\n';

      expectCallDiagnostics(createDiagnosticProject(source), [
        { code: 'missing-positional-argument' },
      ]);
    });
  });
});

describe('analyzeEmbeddedCode', () => {
  describe('診断の抑制と重複を制御する場合', () => {
    test('内側のignoreを仮想行へ適用し、外側へ漏らさない', () => {
      const source = `${String.raw`run_code code=$'missing-one # zls: ignore\nmissing-two'`}\nmissing-three\n`;
      const items = callDiagnostics(report(createDiagnosticProject(source)).items);

      expect(items).toMatchObject([
        {
          code: 'undefined-command',
          message: 'missing-two is not defined in the project or shell environment.',
          range: {
            start: { line: 0, character: source.indexOf('missing-two') },
            end: { line: 0, character: source.indexOf('missing-two') + 'missing-two'.length },
          },
        },
        {
          code: 'undefined-command',
          message: 'missing-three is not defined in the project or shell environment.',
          range: {
            start: { line: 1, character: 0 },
            end: { line: 1, character: 'missing-three'.length },
          },
        },
      ]);
    });

    test('外側の制御コメントで同じ物理行のコード診断を抑制する', () => {
      const project = createDiagnosticProject(
        "run_code code='missing-command' # zls: ignore undefined-command\n",
      );

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('外側のコマンド置換は重複診断しない', () => {
      const source = 'run_code code="$(missing-command)"\n';

      const project = createDiagnosticProject(source);

      const diagnostics = report(project).items;

      expect(callDiagnostics(diagnostics)).toHaveLength(1);
    });
  });
});
