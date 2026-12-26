import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { InitializeParams } from 'vscode-languageserver/node';
import { InitializedNotification, InitializeRequest } from 'vscode-languageserver/node';
import { clientDocuments } from './clientDocuments';
import { type LspClientOptions, startClient } from './clientProcess';
import { LspTimeout } from './timeouts';

type InitializeClientOptions = {
  projectRoot: string;
  supportsRefresh: boolean;
  supportsWatchRegistration?: boolean;
  supportsConfiguration?: boolean;
  includeWorkspace?: boolean;
};

export function createLspClient(options: LspClientOptions = {}) {
  const { connection, trace, close } = startClient(options);

  return {
    connection,
    trace: {
      get registrations(): readonly string[] {
        return [...trace.registrations];
      },
      get refreshRequests(): readonly string[] {
        return [...trace.refreshRequests];
      },
    },
    async initialize({
      projectRoot: root,
      supportsRefresh: refreshSupport,
      supportsWatchRegistration: watchRegistration = false,
      includeWorkspace: workspace = true,
      supportsConfiguration: hasConfiguration = false,
    }: InitializeClientOptions) {
      const params: InitializeParams = {
        processId: null,
        rootUri: workspace ? pathToFileURL(root).href : null,
        workspaceFolders: workspace ? [{ name: 'fixture', uri: pathToFileURL(root).href }] : null,
        capabilities: {
          workspace: {
            didChangeWatchedFiles: { dynamicRegistration: watchRegistration },
            configuration: hasConfiguration,
            didChangeConfiguration: { dynamicRegistration: hasConfiguration },
            diagnostics: { refreshSupport },
          },
        },
        initializationOptions: { zPath: workspace ? path.join(root, 'unused-legacy-root') : root },
      };
      const result = await LspTimeout.request(
        connection.sendRequest(InitializeRequest.type, params),
      );
      await connection.sendNotification(InitializedNotification.type, {});

      return result;
    },
    documents: clientDocuments(connection),
    close,
  };
}
