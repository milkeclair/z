import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, expect, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { readShellEnvironment } from '../../src/diagnostics/environment';
import { analyzeFixture } from './analyzeFixture';
import { callDiagnostics } from './callDiagnostics';
import { createTemporaryDirectories } from './tempDirectories';

type ShellEnvironment = Awaited<ReturnType<typeof readShellEnvironment>>;

const definition = '# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\n';

const shellConfig = [
  "alias fixture-shell-alias='print value'",
  "alias -g FIXTURE_GLOBAL='one two'",
  'alias -s fixture_suffix=cat',
  'fixture-shell-function() { : }',
  'autoload -Uz fixture-shell-autoload',
].join('\n');

function prepareShell(zshrc: string, shouldProbe: boolean) {
  const shellDirectories = createTemporaryDirectories();
  const shell: { environment?: ShellEnvironment } = {};

  afterAll(() => shellDirectories.cleanup());

  if (shouldProbe) {
    beforeAll(async () => {
      const environment = await initialize();

      expect(environment.kind).toBe('available');
    });
  }

  async function initialize(): Promise<ShellEnvironment> {
    const shellRoot = shellDirectories.create('z-diag-shell-');
    fs.writeFileSync(path.join(shellRoot, '.zshrc'), zshrc);
    shell.environment = await readShellEnvironment({
      env: { ...process.env, ZDOTDIR: shellRoot },
    });

    return shell.environment;
  }

  return shell;
}

/** 診断テストでシェル環境と個別プロジェクトの資源を分ける。 */
export function createDiagnosticFixture({
  definitionFile = 'definition.zsh',
  zshrc = shellConfig,
  shouldProbe = true,
}: {
  readonly definitionFile?: string;
  readonly zshrc?: string;
  readonly shouldProbe?: boolean;
} = {}) {
  const shell = prepareShell(zshrc, shouldProbe);
  const projects = createTemporaryDirectories();
  afterEach(() => {
    vi.restoreAllMocks();
    projects.cleanup();
  });

  function prepare(
    content: string,
    {
      definitions = definition,
      environment = shell.environment,
    }: { readonly definitions?: string; readonly environment?: ShellEnvironment } = {},
  ) {
    const root = projects.create('z-diag-');
    const filename = path.join(root, definitionFile);
    const definitionUri = pathToFileURL(filename).href;
    fs.writeFileSync(filename, definitions);
    const document = TextDocument.create(
      pathToFileURL(path.join(root, 'caller.zsh')).href,
      'shellscript',
      1,
      content,
    );
    const { snapshot, diagnostics } = analyzeFixture({
      projectRoot: root,
      documents: [document],
      environment,
    });

    return { root, snapshot, diagnostics, textDocument: document, definitionUri };
  }

  function environment(): ShellEnvironment {
    if (!shell.environment) {
      throw new Error('シェル環境が初期化されていません');
    }

    return shell.environment;
  }

  function report(
    project: Pick<ReturnType<typeof prepare>, 'textDocument' | 'diagnostics'>,
    diagnostics = project.diagnostics,
  ) {
    const items = validateTextDocument({ textDocument: project.textDocument, diagnostics });

    return { items, calls: callDiagnostics(items) };
  }

  function calls(content: string, definitions?: string) {
    const project = prepare(content, { definitions });

    return report(project).calls;
  }

  return { prepare, environment, calls, report };
}
