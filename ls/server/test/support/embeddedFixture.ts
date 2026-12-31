import { expect } from 'vitest';
import type { analyzeFixture } from './analyzeFixture';
import { callDiagnostics } from './callDiagnostics';
import { createDiagnosticFixture } from './diagnosticFixture';

type ShellEnvironment = NonNullable<Parameters<typeof analyzeFixture>[0]['environment']>;
const environment: ShellEnvironment = {
  kind: 'available',
  symbols: {
    commands: new Set(['cat']),
    builtins: new Set(['print', ':', 'true', 'eval', 'alias', 'zmodload']),
    aliases: new Set(),
    globalAliases: new Set(),
    suffixAliases: new Set(),
    functions: new Set(),
  },
  commandBuiltins: false,
};

const definitions = [
  '# $code [code]: commands',
  'run_code() { print "$code" }',
  '# $1: value',
  'needs() { print "$1" }',
  '',
].join('\n');

export function embeddedFixture() {
  const fixture = createDiagnosticFixture({ shouldProbe: false });
  function createDiagnosticProject(content: string, documentation = definitions) {
    return fixture.prepare(content, { definitions: documentation, environment });
  }

  function reportFor(
    files: ReturnType<typeof createDiagnosticProject>['diagnostics']['files'],
    uri: string,
  ) {
    const report = files.get(uri);

    if (!report) {
      throw new Error('caller report expected');
    }

    return report;
  }

  // コードを解析して、呼び出しに関する診断だけを入力ごとに検証する。
  function expectCallDiagnostics(
    project: ReturnType<typeof createDiagnosticProject>,
    expected: readonly Partial<ReturnType<typeof fixture.report>['items'][number]>[],
  ): void {
    const { items: diagnostics } = fixture.report(project);

    expect(callDiagnostics(diagnostics)).toMatchObject(expected);
  }

  // 認識した埋め込みコードの未定義コマンドは、元の文字列上の正確な範囲で報告する。
  function expectMissingCommand(source: string, documentation = definitions): void {
    const command = 'missing-command';
    const project = createDiagnosticProject(source, documentation);
    const start = source.indexOf(command);

    const { items: diagnostics } = fixture.report(project);

    expect(callDiagnostics(diagnostics)).toMatchObject([
      {
        code: 'undefined-command',
        message: 'missing-command is not defined in the project or shell environment.',
        range: {
          start: { line: 0, character: start },
          end: { line: 0, character: start + command.length },
        },
      },
    ]);
  }

  return {
    createDiagnosticProject,
    reportFor,
    expectMissingCommand,
    expectCallDiagnostics,
    report: fixture.report,
    shell: { definitions, environment },
  };
}
