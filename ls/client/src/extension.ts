import path from 'node:path';
import { type ExtensionContext, workspace } from 'vscode';
import {
  LanguageClient,
  type LanguageClientOptions,
  type NodeModule,
  type ServerOptions,
  TransportKind,
} from 'vscode-languageclient/node';

function createClientLifecycle() {
  const active: { client?: LanguageClient } = {};

  return {
    start(client: LanguageClient): void {
      active.client = client;
      void client.start();
    },
    stop() {
      return active.client?.stop();
    },
  };
}

const clientLifecycle = createClientLifecycle();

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

export function activate(context: ExtensionContext): void {
  const client = new LanguageClient(
    'z-ls',
    'z-ls',
    createServerOptions(context),
    createClientOptions(),
  );
  clientLifecycle.start(client);
}

export function deactivate() {
  return clientLifecycle.stop();
}
