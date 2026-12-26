import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  DidChangeWatchedFilesNotification,
  FileChangeType,
  WorkspaceDiagnosticRequest,
} from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { DiagnosticFixture } from './diagnosticFixture';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

/** 開いている文書を3版まで編集し、最後の内容で診断を抑制する。 */
async function openWorkspaceCaller() {
  const root = createProjectDirectory();
  fs.writeFileSync(path.join(root, '.zshrc'), '');
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  const client = createLspClient({ env: { ...process.env, ZDOTDIR: root } });
  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, capabilities: { diagnosticRefresh: false } });
  await client.documents.open(caller, 'fixture-unresolved-command\n');
  await client.documents.edit(caller, { content: 'print value\n' });
  await client.documents.edit(caller, {
    content: 'fixture-unresolved-command # zls: ignore\n',
  });

  return { root, caller, client };
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('workspaceの診断を同期する場合', () => {
    test('workspace診断は文書版を保持し、削除したファイルの報告を空にする', async () => {
      const { root, caller, client } = await openWorkspaceCaller();

      const removed = path.join(root, 'removed.zsh');
      const removedUri = pathToFileURL(removed).href;
      fs.writeFileSync(removed, 'fixture-unresolved-command\n');
      await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [{ uri: removedUri, type: FileChangeType.Created }],
      });
      const workspace = await LspTimeout.request(
        client.connection.sendRequest(WorkspaceDiagnosticRequest.type, { previousResultIds: [] }),
      );

      expect(DiagnosticFixture.reportAt(workspace.items, removedUri)).toMatchObject({
        version: null,
        items: [{ code: 'undefined-command' }],
      });
      expect(DiagnosticFixture.reportAt(workspace.items, caller)).toMatchObject({
        version: 3,
        items: [],
      });
      const previous = DiagnosticFixture.reportAt(workspace.items, removedUri);

      if (!previous?.resultId) {
        throw new Error('workspace resultId required');
      }

      fs.unlinkSync(removed);
      await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [{ uri: removedUri, type: FileChangeType.Deleted }],
      });
      const deleted = await LspTimeout.request(
        client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
          previousResultIds: [{ uri: removedUri, value: previous.resultId }],
        }),
      );

      expect(DiagnosticFixture.reportAt(deleted.items, removedUri)).toMatchObject({
        version: null,
        items: [],
      });
    });
  });
});
