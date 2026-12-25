import { DocumentDiagnosticReportKind } from 'vscode-languageserver/node';
import type { WorkspaceDiagnosticsReport } from '../diagnostics/type';
import type { DiagnosticSnapshot } from './model';

type ReportItem = WorkspaceDiagnosticsReport['items'][number];

export function workspaceDiagnostics({
  diagnostics,
  previousResultIds = [],
}: {
  readonly diagnostics: Pick<DiagnosticSnapshot, 'files'>;
  readonly previousResultIds?: readonly {
    readonly uri: string;
    readonly value: string;
  }[];
}): WorkspaceDiagnosticsReport {
  const items: ReportItem[] = [];
  const reported = new Set<string>();

  for (const [uri, file] of diagnostics.files) {
    if (!file.source.project) {
      continue;
    }

    items.push({
      uri,
      version: file.source.version,
      resultId: file.resultId,
      kind: DocumentDiagnosticReportKind.Full,
      items: [...file.items],
    });
    reported.add(uri);
  }

  for (const previous of previousResultIds) {
    if (reported.has(previous.uri)) {
      continue;
    }

    items.push({
      uri: previous.uri,
      version: null,
      kind: DocumentDiagnosticReportKind.Full,
      items: [],
    });
    reported.add(previous.uri);
  }

  return { items };
}
