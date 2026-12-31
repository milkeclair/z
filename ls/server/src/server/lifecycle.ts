import type { InitializeParams } from 'vscode-languageserver/node';
import { DidChangeWatchedFilesNotification } from 'vscode-languageserver/node';
import { refreshDiagnosticSnapshot } from '../diagnosticSnapshot/snapshot';
import { readShellEnvironment } from '../diagnostics/environment';
import { requestAnalysis } from './analysis';
import { configurationLifecycle } from './configuration';
import { zInitialize } from './initialize';
import { startPeriodicRescan } from './periodicRescan';
import type { ServerContext } from './state';

async function initializeServer(context: ServerContext, params: InitializeParams) {
  const { sessionState, connection } = context;

  const initialized = zInitialize(params);
  const environment = await readShellEnvironment();

  if (environment.kind === 'unavailable') {
    connection.console.warn(`Shell environment unavailable: ${environment.reason}`);
  }

  const current = sessionState.read();
  sessionState.replace({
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
      showPrivateFunctions: initialized.settings.showPrivateFunctions,
      supportsRefresh: params.capabilities.workspace?.diagnostics?.refreshSupport === true,
      supportsWatchRegistration:
        params.capabilities.workspace?.didChangeWatchedFiles?.dynamicRegistration === true,
      configuration: {
        pull: params.capabilities.workspace?.configuration === true,
        dynamicRegistration:
          params.capabilities.workspace?.didChangeConfiguration?.dynamicRegistration === true,
      },
    },
  });

  return initialized.serverCapabilities;
}

function startWatching(context: ServerContext) {
  const { sessionState, connection } = context;

  const current = sessionState.read();

  if (current.stopped) {
    return;
  }

  current.watching.stopRescan?.();
  const stopRescan = startPeriodicRescan(
    () => {
      if (sessionState.read().analysis.snapshot.hydrator.projectRoot) {
        requestAnalysis(context, { kind: 'rescan' });
      }
    },
    (error) => connection.console.error(`Periodic rescan failed: ${String(error)}`),
  );
  sessionState.update((previous) => ({
    ...previous,
    watching: { ...previous.watching, stopRescan },
  }));

  if (current.client.supportsWatchRegistration) {
    void connection.client
      .register(DidChangeWatchedFilesNotification.type, {
        watchers: [{ globPattern: '**/*.zsh' }],
      })
      .then(() => {
        if (sessionState.read().stopped) {
          return;
        }

        requestAnalysis(context, { kind: 'rescan' });
        sessionState.update((previous) => ({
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

function stopServer(context: ServerContext) {
  const { sessionState } = context;

  const current = sessionState.read();
  sessionState.replace({
    ...current,
    stopped: true,
    watching: { ready: false, stopRescan: undefined },
    scheduled: { pending: null, analysisTimer: undefined, refreshTimer: undefined },
  });
  current.watching.stopRescan?.();
  clearTimeout(current.scheduled.analysisTimer);
  clearTimeout(current.scheduled.refreshTimer);
}

export function registerServerLifecycle(context: ServerContext): void {
  const { connection, documents } = context;
  const configuration = configurationLifecycle(context);

  connection.onInitialize((params) => initializeServer(context, params));
  connection.onInitialized(() => {
    startWatching(context);
    configuration.start();
  });
  connection.onDidChangeConfiguration(configuration.change);
  connection.onShutdown(() => stopServer(context));

  connection.onDidChangeWatchedFiles((params) =>
    requestAnalysis(context, {
      kind: 'change',
      uris: params.changes.map((change) => change.uri),
      timing: 'debounced',
    }),
  );
  documents.onDidChangeContent(() =>
    requestAnalysis(context, { kind: 'change', uris: [], timing: 'debounced' }),
  );
  documents.onDidSave((event) =>
    requestAnalysis(context, { kind: 'change', uris: [event.document.uri], timing: 'immediate' }),
  );
  documents.onDidClose((event) =>
    requestAnalysis(context, { kind: 'change', uris: [event.document.uri], timing: 'immediate' }),
  );
}
