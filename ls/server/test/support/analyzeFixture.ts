import type { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import {
  emptyShellEnvironment,
  type ShellEnvironment,
} from '../../src/diagnostics/shellEnvironment';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';

/** 開いているテスト文書と同じ関数索引・シェル環境から診断snapshotを構築する。 */
export function analyzeFixture({
  projectRoot,
  document,
  environment = emptyShellEnvironment(),
}: {
  readonly projectRoot: string;
  readonly document: TextDocument;
  readonly environment?: ShellEnvironment;
}) {
  const snapshot = refreshFunctionSnapshot({ projectRoot, documents: [document] });
  const diagnostics = refreshDiagnosticSnapshot({ snapshot, environment });

  return { snapshot, diagnostics };
}
