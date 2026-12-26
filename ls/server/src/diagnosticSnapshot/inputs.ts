import { pathToFileURL } from 'node:url';
import { collectFileFacts } from '../diagnostics/facts';
import type { DocumentSnapshots } from '../refreshFunctions/documents';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { AnalyzedInput, DiagnosticInput, FileDiagnostics } from './model';

/** 開いている文書を優先し、最終的に選ばれたファイルについてだけ解析済みの事実を取得する。 */
export function diagnosticInputs({
  projectFiles,
  documents,
  previous,
}: {
  readonly projectFiles: ReadonlyMap<string, ZshFileHydration>;
  readonly documents: DocumentSnapshots;
  readonly previous: ReadonlyMap<string, FileDiagnostics>;
}): ReadonlyMap<string, AnalyzedInput> {
  const inputs = new Map<string, DiagnosticInput>();

  for (const file of projectFiles.values()) {
    inputs.set(pathToFileURL(file.sourceFile).href, { file, version: null, project: true });
  }

  for (const [uri, document] of documents) {
    inputs.set(uri, {
      file: document.file,
      version: document.revision.version,
      project: document.kind === 'project',
    });
  }

  const analyzed = new Map<string, AnalyzedInput>();

  for (const [uri, input] of inputs) {
    const cached = previous.get(uri);
    const facts =
      cached?.source.file === input.file
        ? cached.source.facts
        : collectFileFacts(input.file.analysis, input.file);
    analyzed.set(uri, { ...input, facts });
  }

  return analyzed;
}
