import path from 'node:path';
import { type ExtensionContext, workspace } from 'vscode';
import {
  LanguageClient,
  type LanguageClientOptions,
  type NodeModule,
  type ServerOptions,
  TransportKind,
} from 'vscode-languageclient/node';

function createServerLaunch(serverModule: string): NodeModule {
  return {
    module: serverModule,
    transport: TransportKind.ipc,
    options: {
      cwd: path.dirname(serverModule),
      execArgv: ['--no-allocation-site-pretenuring'],
    },
  };
}

function createServerOptions(context: ExtensionContext): ServerOptions {
  const serverModule = context.asAbsolutePath(path.join('server', 'dist', 'server.js'));

  return {
    run: createServerLaunch(serverModule),
    debug: createServerLaunch(serverModule),
  };
}

function createClientOptions(): LanguageClientOptions {
  const configuration = workspace.getConfiguration('z-ls');

  return {
    documentSelector: [{ scheme: 'file', language: 'shellscript' }],
    synchronize: {
      fileEvents: workspace.createFileSystemWatcher('**/*.{zsh}'),
    },
    initializationOptions: {
      zPath: configuration.get<string>('zPath'),
      completion: {
        showPrivateFunctions:
          configuration.get<boolean>('completion.showPrivateFunctions') ?? false,
      },
    },
  };
}

/** VS Code が同じ拡張インスタンスを起動・停止する間だけクライアントを保持する。 */
function createExtension() {
  const active: { client?: LanguageClient } = {};

  return {
    activate(context: ExtensionContext): void {
      const client = new LanguageClient(
        'z-ls',
        'z-ls',
        createServerOptions(context),
        createClientOptions(),
      );
      active.client = client;
      void client.start();
    },
    deactivate() {
      return active.client?.stop();
    },
  };
}

export = createExtension();
