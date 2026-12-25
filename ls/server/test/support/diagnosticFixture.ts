import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { readShellEnvironment } from '../../src/diagnostics/environment';
import {
  emptyShellEnvironment,
  type ShellEnvironment,
} from '../../src/diagnostics/shellEnvironment';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { createTemporaryDirectories } from './tempDirectories';

const definition = '# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\n';

const shellConfig = [
  "alias fixture-shell-alias='print value'",
  "alias -g FIXTURE_GLOBAL='one two'",
  'alias -s fixture_suffix=cat',
  'fixture-shell-function() { : }',
  'autoload -Uz fixture-shell-autoload',
].join('\n');

/** 診断テストでシェル環境と個別プロジェクトの資源を分ける。 */
export function createDiagnosticFixture({
  definitionFile = 'definition.zsh',
  zshrc = shellConfig,
}: {
  readonly definitionFile?: string;
  readonly zshrc?: string;
} = {}) {
  const shellDirectories = createTemporaryDirectories();
  const projects = createTemporaryDirectories();
  const shellRoot = shellDirectories.create('z-diag-shell-');
  const shell = { environment: emptyShellEnvironment() };

  async function initialize(): Promise<ShellEnvironment> {
    fs.writeFileSync(path.join(shellRoot, '.zshrc'), zshrc);
    shell.environment = await readShellEnvironment({
      env: { ...process.env, ZDOTDIR: shellRoot },
    });

    return shell.environment;
  }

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
    const snapshot = refreshFunctionSnapshot({ projectRoot: root, documents: [document] });
    const diagnostics = refreshDiagnosticSnapshot({ snapshot, environment });

    return { root, snapshot, diagnostics, textDocument: document, definitionUri };
  }

  return {
    initialize,
    prepare,
    environment: () => shell.environment,
    closeShell: shellDirectories.cleanup,
    cleanupProjects: projects.cleanup,
  };
}
