import { performance } from 'node:perf_hooks';
import { refreshDiagnosticSnapshot } from '../diagnosticSnapshot/snapshot';
import type { FunctionSnapshot } from '../refreshFunctions/main';
import { refreshFunctionSnapshot } from '../refreshFunctions/main';
import { localFilePath } from '../util/localFilePath';
import { scheduleDiagnosticsRefresh } from './diagnosticRefresh';
import type { AnalysisScope } from './pendingAnalysis';
import { planAnalysis } from './pendingAnalysis';
import type { ProjectRoots } from './projectRoot';
import type { ServerContext } from './state';

function localFilePaths(uris: readonly string[]): readonly string[] {
  return uris.flatMap((uri) => {
    const file = localFilePath(uri);

    return file === null ? [] : [file];
  });
}

function indexedRoots(
  snapshot: Pick<FunctionSnapshot, 'hydrator' | 'libraryHydrator'>,
): ProjectRoots {
  return {
    projectRoot: snapshot.hydrator.projectRoot,
    libraryRoot: snapshot.libraryHydrator.projectRoot,
  };
}

type RefreshRequest = {
  readonly roots: ProjectRoots;
  readonly scope: AnalysisScope;
};

function currentScope(scope: AnalysisScope, isWatchingReady: boolean): AnalysisScope {
  return isWatchingReady ? scope : { kind: 'full' };
}

function refreshAnalysis(context: ServerContext, request: RefreshRequest): void {
  const { sessionState, documents, connection } = context;

  const current = sessionState.read();
  const scope = currentScope(request.scope, current.watching.ready);
  const snapshot = refreshFunctionSnapshot({
    ...request.roots,
    documents: documents.all(),
    previous: current.analysis.snapshot,
    changedPaths: scope.kind === 'incremental' ? scope.changedPaths : undefined,
  });
  const diagnosticSnapshot = refreshDiagnosticSnapshot({
    snapshot,
    environment: current.analysis.environment,
    previous: current.analysis.diagnosticSnapshot,
  });
  sessionState.replace({
    ...current,
    analysis: { ...current.analysis, snapshot, diagnosticSnapshot },
    scheduled: { ...current.scheduled, pending: null, analysisTimer: undefined },
  });

  if (current.client.supportsRefresh) {
    const timer = scheduleDiagnosticsRefresh({
      previousTimer: current.scheduled.refreshTimer,
      notify: () => connection.languages.diagnostics.refresh(),
      onDispatch: () =>
        sessionState.update((previous) => ({
          ...previous,
          scheduled: { ...previous.scheduled, refreshTimer: undefined },
        })),
      warn: (message) => connection.console.warn(message),
    });
    sessionState.update((previous) => ({
      ...previous,
      scheduled: { ...previous.scheduled, refreshTimer: timer },
    }));
  }
}

function cancelAnalysisTimer({ sessionState }: Pick<ServerContext, 'sessionState'>): void {
  clearTimeout(sessionState.read().scheduled.analysisTimer);
  sessionState.update((previous) => ({
    ...previous,
    scheduled: { ...previous.scheduled, analysisTimer: undefined },
  }));
}

export function flushAnalysis(context: ServerContext): void {
  const { sessionState } = context;
  cancelAnalysisTimer(context);
  const current = sessionState.read();
  const pending = current.scheduled.pending;

  if (!pending) {
    return;
  }

  refreshAnalysis(context, {
    roots: indexedRoots(current.analysis.snapshot),
    scope: pending.scope,
  });
}

type ChangeRequest = {
  readonly uris: readonly string[];
  readonly timing: 'debounced' | 'immediate';
};

export function requestAnalysis(context: ServerContext, change: ChangeRequest): void {
  const { sessionState, connection } = context;

  const current = sessionState.read();

  if (current.stopped) {
    return;
  }

  const scope: AnalysisScope = { kind: 'incremental', changedPaths: localFilePaths(change.uris) };
  const { pending: pendingAnalysis, delayMs } = planAnalysis(current.scheduled.pending, {
    scope: currentScope(scope, current.watching.ready),
    now: performance.now(),
  });
  clearTimeout(current.scheduled.analysisTimer);
  const timer =
    change.timing === 'debounced'
      ? setTimeout(() => {
          try {
            flushAnalysis(context);
          } catch (error: unknown) {
            connection.console.error(`Analysis refresh failed: ${String(error)}`);
          }
        }, delayMs)
      : undefined;
  sessionState.replace({
    ...current,
    scheduled: { ...current.scheduled, pending: pendingAnalysis, analysisTimer: timer },
  });

  if (change.timing === 'immediate') {
    refreshAnalysis(context, {
      roots: indexedRoots(current.analysis.snapshot),
      scope: pendingAnalysis.scope,
    });
  }
}

export function refreshAll(
  context: ServerContext,
  roots = indexedRoots(context.sessionState.read().analysis.snapshot),
): void {
  cancelAnalysisTimer(context);
  refreshAnalysis(context, { roots, scope: { kind: 'full' } });
}
