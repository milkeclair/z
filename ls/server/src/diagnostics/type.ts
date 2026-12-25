import type { DiagnosticSeverity, DocumentDiagnosticReportKind } from 'vscode-languageserver/node';

export type Diagnostics = {
  readonly severity: DiagnosticSeverity;
  readonly code?: string;
  readonly range: {
    readonly start: {
      readonly line: number;
      readonly character: number;
    };
    readonly end: {
      readonly line: number;
      readonly character: number;
    };
  };
  readonly message: string;
  readonly source: string;
};

export type WorkspaceDocumentReport = {
  uri: string;
  version: number | null;
  resultId?: string;
  kind: typeof DocumentDiagnosticReportKind.Full;
  items: readonly Diagnostics[];
};

export type WorkspaceDiagnosticsReport = {
  readonly items: readonly WorkspaceDocumentReport[];
};
