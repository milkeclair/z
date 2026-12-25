import type { CompletionItem, ProtocolConnection } from 'vscode-languageserver/node';
import {
  CompletionRequest,
  DidChangeTextDocumentNotification,
  DidCloseTextDocumentNotification,
  DidOpenTextDocumentNotification,
  DidSaveTextDocumentNotification,
} from 'vscode-languageserver/node';
import { CompletionFixture } from './completionFixture';
import { LspTimeout } from './timeouts';

export function clientDocuments(connection: ProtocolConnection) {
  const versions = new Map<string, number>();

  return {
    async open(uri: string, content: string) {
      const version = 1;
      await connection.sendNotification(DidOpenTextDocumentNotification.type, {
        textDocument: { uri, version, languageId: 'shellscript', text: content },
      });
      versions.set(uri, version);
    },
    async edit(uri: string, { content, version }: { content: string; version?: number }) {
      const previous = versions.get(uri);

      if (previous === undefined) {
        throw new Error('Open the document before editing');
      }

      const next = version ?? previous + 1;
      await connection.sendNotification(DidChangeTextDocumentNotification.type, {
        textDocument: { uri, version: next },
        contentChanges: [{ text: content }],
      });
      versions.set(uri, next);
    },
    async save(uri: string) {
      await connection.sendNotification(DidSaveTextDocumentNotification.type, {
        textDocument: { uri },
      });
    },
    async closeDocument(uri: string) {
      await connection.sendNotification(DidCloseTextDocumentNotification.type, {
        textDocument: { uri },
      });
      versions.delete(uri);
    },
    async items(uri: string, character = 2): Promise<CompletionItem[]> {
      const result = await LspTimeout.request(
        connection.sendRequest(CompletionRequest.type, {
          textDocument: { uri },
          position: { line: 0, character },
        }),
      );

      return CompletionFixture.items(result);
    },
  };
}
