import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { InitializeParams } from 'vscode-languageserver/node';
import { InitializedNotification, InitializeRequest } from 'vscode-languageserver/node';
import { clientDocuments } from './clientDocuments';
import { type LspClientOptions, startClient } from './clientProcess';
import { LspTimeout } from './timeouts';

export type WorkspaceSupport = {
  readonly diagnosticRefresh?: boolean;
  readonly watchRegistration?: boolean;
  readonly configuration?: boolean;
};

type InitializeClientOptions = {
  projectRoot: string;
  capabilities: WorkspaceSupport;
  includeWorkspace?: boolean;
  zPath?: string;
};

export function createLspClient(options: LspClientOptions = {}) {
  const { connection, trace, close } = startClient(options);

  return {
    connection,
    trace: {
      registrations(): readonly string[] {
        return [...trace.registrations];
      },
      get refreshRequests(): readonly string[] {
        return [...trace.refreshRequests];
      },
    },
    async initialize({
      projectRoot: root,
      capabilities,
      includeWorkspace: workspace = true,
      zPath = workspace ? path.join(root, 'unused-legacy-root') : root,
    }: InitializeClientOptions) {
      const configuration = capabilities.configuration === true;
      const params: InitializeParams = {
        processId: null,
        rootUri: workspace ? pathToFileURL(root).href : null,
        workspaceFolders: workspace ? [{ name: 'fixture', uri: pathToFileURL(root).href }] : null,
        capabilities: {
          workspace: {
            didChangeWatchedFiles: { dynamicRegistration: capabilities.watchRegistration === true },
            configuration,
            didChangeConfiguration: { dynamicRegistration: configuration },
            diagnostics: { refreshSupport: capabilities.diagnosticRefresh === true },
          },
        },
        initializationOptions: { zPath },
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
