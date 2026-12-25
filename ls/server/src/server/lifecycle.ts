import type { DidChangeConfigurationParams, InitializeParams } from 'vscode-languageserver/node';
import { DidChangeWatchedFilesNotification } from 'vscode-languageserver/node';
import { refreshDiagnosticSnapshot } from '../diagnosticSnapshot/snapshot';
import { readShellEnvironment } from '../diagnostics/environment';
import { flushAnalysis, refreshAll, scheduleAnalysis, scheduleUriChanges } from './analysis';
import { zInitialize, zSettingsFromConfigurationNotification } from './initialize';
import { startPeriodicRescan } from './periodicRescan';
import { projectRootFromSettings } from './projectRoot';
import type { ServerContext } from './state';

async function initializeServer(context: ServerContext, params: InitializeParams) {
  const { state, connection } = context;

  const initialized = zInitialize(params);
  const environment = await readShellEnvironment();

  if (environment.kind === 'unavailable') {
    connection.console.warn(`Shell environment unavailable: ${environment.reason}`);
  }

  const current = state.read();
  state.replace({
    ...current,
    analysis: {
      snapshot: initialized.snapshot,
      environment,
      diagnosticSnapshot: refreshDiagnosticSnapshot({
        snapshot: initialized.snapshot,
        environment,
      }),
    },
    client: {
      workspaceRoot: initialized.workspaceRoot,
      showPrivateFunctions: initialized.settings.completion.showPrivateFunctions,
      supportsRefresh: params.capabilities.workspace?.diagnostics?.refreshSupport === true,
      supportsWatchRegistration:
        params.capabilities.workspace?.didChangeWatchedFiles?.dynamicRegistration === true,
    },
  });

  return initialized.serverCapabilities;
}

function startWatching(context: ServerContext) {
  const { state, connection } = context;

  const current = state.read();

  if (current.stopped) {
    return;
  }

  current.watching.stopRescan?.();
  const stopRescan = startPeriodicRescan(
    () => {
      if (state.read().analysis.snapshot.hydrator.projectRoot) {
        refreshAll(context);
      }
    },
    (error) => connection.console.error(`Periodic rescan failed: ${String(error)}`),
  );
  state.update((previous) => ({ ...previous, watching: { ...previous.watching, stopRescan } }));

  if (current.client.supportsWatchRegistration) {
    void connection.client
      .register(DidChangeWatchedFilesNotification.type, {
        watchers: [{ globPattern: '**/*.zsh' }],
      })
      .then(() => {
        if (state.read().stopped) {
          return;
        }

        refreshAll(context);
        state.update((previous) => ({
          ...previous,
          watching: {
            ...previous.watching,
            ready:
              previous.client.workspaceRoot !== '' &&
              previous.analysis.snapshot.hydrator.projectRoot === previous.client.workspaceRoot,
          },
        }));
      })
      .catch((error: unknown) =>
        connection.console.warn(`File watcher registration failed: ${String(error)}`),
      );
  }
}

function applyConfiguration(context: ServerContext, params: DidChangeConfigurationParams) {
  const { state } = context;

  const settings = zSettingsFromConfigurationNotification(params.settings);
  state.update((previous) => ({
    ...previous,
    client: { ...previous.client, showPrivateFunctions: settings.completion.showPrivateFunctions },
  }));
  refreshAll(context, projectRootFromSettings(state.read().client.workspaceRoot, settings.zPath));
}

function stopServer(context: ServerContext) {
  const { state } = context;

  const current = state.read();
  state.replace({
    ...current,
    stopped: true,
    watching: { ready: false, stopRescan: undefined },
    scheduled: { pending: null, timer: undefined },
    diagnosticsTimer: undefined,
  });
  current.watching.stopRescan?.();
  clearTimeout(current.scheduled.timer);
  clearTimeout(current.diagnosticsTimer);
}

function synchronizeDocument(context: ServerContext, uri: string): void {
  scheduleUriChanges(context, [uri]);
  flushAnalysis(context);
}

export function registerServerLifecycle(context: ServerContext): void {
  const { connection, documents } = context;

  connection.onInitialize((params) => initializeServer(context, params));
  connection.onInitialized(() => startWatching(context));
  connection.onDidChangeConfiguration((params) => applyConfiguration(context, params));
  connection.onShutdown(() => stopServer(context));

  connection.onDidChangeWatchedFiles((params) =>
    scheduleUriChanges(
      context,
      params.changes.map((change) => change.uri),
    ),
  );
  documents.onDidChangeContent(() =>
    scheduleAnalysis(context, { kind: 'incremental', changedPaths: [] }),
  );
  documents.onDidSave((event) => synchronizeDocument(context, event.document.uri));
  documents.onDidClose((event) => synchronizeDocument(context, event.document.uri));
}
