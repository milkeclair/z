import type { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import {
  emptyShellEnvironment,
  type ShellEnvironment,
} from '../../src/diagnostics/shellEnvironment';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';

export type DiagnosticState = {
  readonly snapshot: ReturnType<typeof refreshFunctionSnapshot>;
  readonly diagnostics: ReturnType<typeof refreshDiagnosticSnapshot>;
};

/** 開いている文書とシェル環境の解析結果を構築し、編集時は直前の状態から更新する。 */
export function analyzeFixture({
  projectRoot,
  documents,
  environment = emptyShellEnvironment(),
  previous,
}: {
  readonly projectRoot: string;
  readonly documents: readonly TextDocument[];
  readonly environment?: ShellEnvironment;
  readonly previous?: Partial<DiagnosticState>;
}): DiagnosticState {
  const snapshot = refreshFunctionSnapshot({
    projectRoot,
    documents,
    previous: previous?.snapshot,
  });
  const diagnostics = refreshDiagnosticSnapshot({
    snapshot,
    environment,
    previous: previous?.diagnostics,
  });

  return { snapshot, diagnostics };
}
