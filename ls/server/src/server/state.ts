import type { Connection, TextDocuments } from 'vscode-languageserver/node';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { createDiagnosticSnapshot } from '../diagnosticSnapshot/create';
import type { DiagnosticSnapshot } from '../diagnosticSnapshot/model';
import type { ShellEnvironment } from '../diagnostics/shellEnvironment';
import { emptyShellEnvironment } from '../diagnostics/shellEnvironment';
import type { FunctionSnapshot } from '../refreshFunctions/main';
import { refreshFunctionSnapshot } from '../refreshFunctions/main';
import type { IoState } from '../util/ioState';
import type { PendingAnalysis } from './pendingAnalysis';

type AnalysisSnapshots = {
  readonly snapshot: FunctionSnapshot;
  readonly diagnosticSnapshot: DiagnosticSnapshot;
  readonly environment: ShellEnvironment;
};

type ClientSettings = {
  readonly workspaceRoot: string;
  readonly showPrivateFunctions: boolean;
  readonly supportsRefresh: boolean;
  readonly supportsWatchRegistration: boolean;
  readonly configuration: {
    readonly pull: boolean;
    readonly dynamicRegistration: boolean;
  };
};

type FileWatching = {
  readonly ready: boolean;
  readonly stopRescan: (() => void) | undefined;
};

type ScheduledWork = {
  readonly pending: PendingAnalysis | null;
  readonly analysisTimer: ReturnType<typeof setTimeout> | undefined;
  readonly refreshTimer: ReturnType<typeof setTimeout> | undefined;
};

type ServerState = {
  readonly analysis: AnalysisSnapshots;
  readonly client: ClientSettings;
  readonly watching: FileWatching;
  readonly scheduled: ScheduledWork;
  readonly stopped: boolean;
};

export type ServerContext = {
  readonly connection: Connection;
  readonly documents: TextDocuments<TextDocument>;
  readonly sessionState: IoState<ServerState>;
};

export function createServerState(): ServerState {
  return {
    analysis: {
      snapshot: refreshFunctionSnapshot({ projectRoot: '', documents: [] }),
      diagnosticSnapshot: createDiagnosticSnapshot(),
      environment: emptyShellEnvironment(),
    },
    client: {
      workspaceRoot: '',
      showPrivateFunctions: false,
      supportsRefresh: false,
      supportsWatchRegistration: false,
      configuration: { pull: false, dynamicRegistration: false },
    },
    watching: { ready: false, stopRescan: undefined },
    scheduled: { pending: null, analysisTimer: undefined, refreshTimer: undefined },
    stopped: false,
  };
}
