import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { refreshDiagnosticSnapshot } from '../diagnosticSnapshot/snapshot';
import { refreshFunctionSnapshot } from '../refreshFunctions/main';
import { scheduleDiagnosticsRefresh } from './diagnosticRefresh';
import type { AnalysisScope } from './pendingAnalysis';
import { analysisDelay, queueAnalysis } from './pendingAnalysis';
import type { ServerContext } from './state';

function localFilePaths(uris: readonly string[]): readonly string[] {
  return uris.flatMap((uri) => {
    try {
      return [fileURLToPath(uri)];
    } catch {
      return [];
    }
  });
}

export function scheduleUriChanges(context: ServerContext, uris: readonly string[]): void {
  scheduleAnalysis(context, { kind: 'incremental', changedPaths: localFilePaths(uris) });
}

type RefreshRequest = {
  readonly root: string;
  readonly scope: AnalysisScope;
};

function currentScope(scope: AnalysisScope, isWatchingReady: boolean): AnalysisScope {
  return isWatchingReady ? scope : { kind: 'full' };
}

function refreshAnalysis(context: ServerContext, request: RefreshRequest): void {
  const { state, documents, connection } = context;

  const current = state.read();
  const scope = currentScope(request.scope, current.watching.ready);
  const snapshot = refreshFunctionSnapshot({
    projectRoot: request.root,
    documents,
    previous: current.analysis.snapshot,
    changedPaths: scope.kind === 'incremental' ? scope.changedPaths : undefined,
  });
  const diagnosticSnapshot = refreshDiagnosticSnapshot({
    snapshot,
    environment: current.analysis.environment,
    previous: current.analysis.diagnosticSnapshot,
  });
  state.replace({
    ...current,
    analysis: { ...current.analysis, snapshot, diagnosticSnapshot },
    scheduled: { pending: null, timer: undefined },
  });
  if (current.client.supportsRefresh) {
    const timer = scheduleDiagnosticsRefresh({
      previousTimer: current.diagnosticsTimer,
      notify: () => connection.languages.diagnostics.refresh(),
      onDispatch: () => state.update((previous) => ({ ...previous, diagnosticsTimer: undefined })),
      warn: (message) => connection.console.warn(message),
    });
    state.update((previous) => ({ ...previous, diagnosticsTimer: timer }));
  }
}

function cancelAnalysisTimer({ state }: Pick<ServerContext, 'state'>): void {
  clearTimeout(state.read().scheduled.timer);
  state.update((previous) => ({
    ...previous,
    scheduled: { ...previous.scheduled, timer: undefined },
  }));
}

export function flushAnalysis(context: ServerContext): void {
  const { state } = context;
  cancelAnalysisTimer(context);
  const current = state.read();
  const pending = current.scheduled.pending;

  if (!pending) {
    return;
  }

  refreshAnalysis(context, {
    root: current.analysis.snapshot.hydrator.projectRoot,
    scope: pending.scope,
  });
}

export function scheduleAnalysis(context: ServerContext, scope: AnalysisScope): void {
  const { state, connection } = context;

  const current = state.read();

  if (current.stopped) {
    return;
  }

  const now = performance.now();
  const pendingAnalysis = queueAnalysis(current.scheduled.pending, {
    scope: currentScope(scope, current.watching.ready),
    now,
  });
  clearTimeout(current.scheduled.timer);
  const timer = setTimeout(
    () => {
      try {
        flushAnalysis(context);
      } catch (error: unknown) {
        connection.console.error(`Analysis refresh failed: ${String(error)}`);
      }
    },
    analysisDelay(pendingAnalysis, now),
  );
  state.replace({ ...current, scheduled: { pending: pendingAnalysis, timer } });
}

export function refreshAll(
  context: ServerContext,
  root = context.state.read().analysis.snapshot.hydrator.projectRoot,
): void {
  cancelAnalysisTimer(context);
  refreshAnalysis(context, { root, scope: { kind: 'full' } });
}
