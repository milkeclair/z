import { pathToFileURL } from 'node:url';
import {
  DidChangeConfigurationNotification,
  type DidChangeConfigurationParams,
} from 'vscode-languageserver/node';
import { createIoState, type IoState } from '../util/ioState';
import { requestAnalysis } from './analysis';
import { resolveProjectRoots } from './projectRoot';
import { readSettings, type ServerSettings } from './settings';
import type { ServerContext } from './state';

/** 接続に有効な設定だけを更新し、解析対象のルートに反映する。 */
function applySettings(context: ServerContext, settings: ServerSettings): void {
  const { sessionState } = context;
  const current = sessionState.read();
  const roots = resolveProjectRoots(current.client.workspaceRoot, settings.zPath);

  if (current.stopped) {
    return;
  }

  if (current.client.showPrivateFunctions !== settings.showPrivateFunctions) {
    sessionState.update((previous) => ({
      ...previous,
      client: {
        ...previous.client,
        showPrivateFunctions: settings.showPrivateFunctions,
      },
    }));
  }

  const { snapshot } = current.analysis;

  if (
    snapshot.hydrator.projectRoot !== roots.projectRoot ||
    snapshot.libraryHydrator.projectRoot !== roots.libraryRoot
  ) {
    requestAnalysis(context, { kind: 'rescan', roots });
  }
}

/** 取得時点のスコープと応答の世代を照合して、最新設定だけを反映する。 */
async function pullSettings(context: ServerContext, requests: IoState<number>): Promise<void> {
  const { connection, sessionState } = context;
  const current = sessionState.read();

  if (current.stopped) {
    return;
  }

  const request = requests.read() + 1;
  requests.replace(request);

  const item = {
    section: 'z-ls',
    ...(current.client.workspaceRoot
      ? { scopeUri: pathToFileURL(current.client.workspaceRoot).href }
      : {}),
  };

  try {
    const value: unknown = await connection.workspace.getConfiguration(item);

    // 後から開始された問い合わせ、または終了済みの接続に古い応答を反映しない。
    if (
      requests.read() !== request ||
      sessionState.read().stopped ||
      typeof value !== 'object' ||
      value === null ||
      Array.isArray(value)
    ) {
      return;
    }

    applySettings(context, readSettings(value));
  } catch (error: unknown) {
    connection.console.warn(`Configuration request failed: ${String(error)}`);
  }
}

/** pull方式の接続では通知を契機に設定を取得し、従来方式の接続では通知の値を読む。 */
export function configurationLifecycle(context: ServerContext) {
  const { connection, sessionState } = context;
  const requests = createIoState(0);

  function start(): void {
    const { configuration } = sessionState.read().client;

    if (!configuration.pull || sessionState.read().stopped) {
      return;
    }

    if (configuration.dynamicRegistration) {
      void connection.client
        .register(DidChangeConfigurationNotification.type, {})
        .catch((error: unknown) =>
          connection.console.warn(`Configuration registration failed: ${String(error)}`),
        );
    }

    void pullSettings(context, requests);
  }

  function change(params: DidChangeConfigurationParams): void {
    if (sessionState.read().client.configuration.pull) {
      void pullSettings(context, requests);
    } else {
      applySettings(context, readSettings(params.settings, 'notification'));
    }
  }

  return { start, change };
}
