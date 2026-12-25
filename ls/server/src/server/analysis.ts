import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { refreshDiagnosticSnapshot } from '../diagnosticSnapshot/snapshot';
import { refreshFunctionSnapshot } from '../refreshFunctions/main';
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
  scheduleAnalysis(context, localFilePaths(uris));
}

const diagnosticRefreshDelayMs = 500;

function scheduleDiagnosticsRefresh(context: ServerContext): void {
  const { state, connection } = context;

  const current = state.read();

  if (!current.client.supportsRefresh) {
    return;
  }

  clearTimeout(current.diagnosticsTimer);
  const timer = setTimeout(() => {
    state.update((previous) => ({ ...previous, diagnosticsTimer: undefined }));
    void connection.languages.diagnostics.refresh().catch((error: unknown) => {
      connection.console.warn(`Diagnostic refresh failed: ${String(error)}`);
    });
  }, diagnosticRefreshDelayMs);
  state.update((previous) => ({ ...previous, diagnosticsTimer: timer }));
}

function refreshAnalysis(
  context: ServerContext,
  root = context.state.read().analysis.snapshot.hydrator.projectRoot,
  changedPaths?: readonly string[],
): void {
  const { state, documents } = context;

  const current = state.read();
  const snapshot = refreshFunctionSnapshot({
    projectRoot: root,
    documents,
    previous: current.analysis.snapshot,
    changedPaths: current.watching.ready ? changedPaths : undefined,
  });
  const diagnosticSnapshot = refreshDiagnosticSnapshot({
    snapshot,
    environment: current.analysis.environment,
    previous: current.analysis.diagnosticSnapshot,
  });
  state.replace({ ...current, analysis: { ...current.analysis, snapshot, diagnosticSnapshot } });
  scheduleDiagnosticsRefresh(context);
}

export function flushAnalysis(context: ServerContext): void {
  const { state } = context;

  const current = state.read();
  clearTimeout(current.scheduled.timer);
  state.update((previous) => ({
    ...previous,
    scheduled: { ...previous.scheduled, timer: undefined },
  }));

  if (!current.scheduled.pending) {
    return;
  }

  refreshAnalysis(
    context,
    current.analysis.snapshot.hydrator.projectRoot,
    current.scheduled.pending.changedPaths,
  );
  state.update((previous) => ({ ...previous, scheduled: { pending: null, timer: undefined } }));
}

export function scheduleAnalysis(
  context: ServerContext,
  changedPaths: readonly string[] | undefined,
): void {
  const { state, connection } = context;

  const current = state.read();

  if (current.stopped) {
    return;
  }

  const now = performance.now();
  const pendingAnalysis = queueAnalysis(
    current.scheduled.pending,
    current.watching.ready ? changedPaths : undefined,
    now,
  );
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
  const { state } = context;

  clearTimeout(state.read().scheduled.timer);
  state.update((previous) => ({
    ...previous,
    scheduled: { ...previous.scheduled, timer: undefined },
  }));
  refreshAnalysis(context, root);
  state.update((previous) => ({ ...previous, scheduled: { pending: null, timer: undefined } }));
}
