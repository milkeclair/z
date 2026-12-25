import { pathToFileURL } from 'node:url';
import {
  DidChangeConfigurationNotification,
  type DidChangeConfigurationParams,
} from 'vscode-languageserver/node';
import { createIoState } from '../util/ioState';
import { refreshAll } from './analysis';
import { projectRootFromSettings } from './projectRoot';
import { readSettings, settingsFromNotification, type ZLsSettings } from './settings';
import type { ServerContext } from './state';

/** 接続に有効な設定だけを更新し、解析対象のルートに反映する。 */
function applySettings(context: ServerContext, settings: ZLsSettings): void {
  const { state } = context;
  const current = state.read();
  const root = projectRootFromSettings(current.client.workspaceRoot, settings.zPath);

  if (current.stopped) {
    return;
  }

  if (current.client.showPrivateFunctions !== settings.completion.showPrivateFunctions) {
    state.update((previous) => ({
      ...previous,
      client: {
        ...previous.client,
        showPrivateFunctions: settings.completion.showPrivateFunctions,
      },
    }));
  }

  if (current.analysis.snapshot.hydrator.projectRoot !== root) {
    refreshAll(context, root);
  }
}

/** pull方式の接続では通知を契機に設定を取得し、従来方式の接続では通知の値を読む。 */
export function configurationLifecycle(context: ServerContext) {
  const { connection, state } = context;
  const requests = createIoState(0);

  async function pull(): Promise<void> {
    const current = state.read();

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
        state.read().stopped ||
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

  function start(): void {
    const { configuration } = state.read().client;

    if (!configuration.pull || state.read().stopped) {
      return;
    }

    if (configuration.dynamicRegistration) {
      void connection.client
        .register(DidChangeConfigurationNotification.type, {})
        .catch((error: unknown) =>
          connection.console.warn(`Configuration registration failed: ${String(error)}`),
        );
    }

    void pull();
  }

  function change(params: DidChangeConfigurationParams): void {
    if (state.read().client.configuration.pull) {
      void pull();
    } else {
      applySettings(context, settingsFromNotification(params.settings));
    }
  }

  return { start, change };
}
