import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  CompletionResolveRequest,
  DidChangeWatchedFilesNotification,
  DocumentDiagnosticRequest,
  FileChangeType,
  HoverRequest,
  SignatureHelpRequest,
} from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { CompletionFixture } from './completionFixture';
import { DiagnosticFixture } from './diagnosticFixture';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

/** 初期diskと未保存文書を同じ接続で開き、実際の補完結果まで取得する。 */
async function openLiveProject() {
  const root = createProjectDirectory();
  const definition = path.join(root, 'functions.zsh');
  const definitionUri = pathToFileURL(definition).href;
  const callerUri = pathToFileURL(path.join(root, 'caller.zsh')).href;
  fs.writeFileSync(definition, '# Disk docs\n# $1: disk\nz.disk() { print "$1" }\n');
  const client = createLspClient();

  onTestFinished(client.close);
  const initialized = await client.initialize({
    projectRoot: root,
    capabilities: { diagnosticRefresh: true, watchRegistration: true },
  });

  expect(initialized.capabilities.textDocumentSync).toMatchObject({ save: true });
  await client.documents.open(callerUri, 'z.');

  expect(await client.documents.completions(callerUri)).toContainEqual(
    expect.objectContaining({ label: 'z.disk' }),
  );

  await client.documents.open(
    definitionUri,
    '# Live docs\n# $1: unsaved\nz.live() { print "$1" }\n',
  );
  const items = await client.documents.completions(callerUri);

  expect(items).toContainEqual(expect.objectContaining({ label: 'z.live' }));
  expect(items).not.toContainEqual(expect.objectContaining({ label: 'z.disk' }));
  const live = CompletionFixture.atLabel(items, 'z.live');

  if (!live) {
    throw new Error('live completion required');
  }

  return {
    root,
    definition: { filename: definition, uri: definitionUri },
    callerUri,
    client,
    live,
  };
}

/** 未保存の定義を変更し、ディスク保存と別ファイルの監視通知が来た状態を作る。 */
async function saveLiveProject({
  root,
  client,
  callerUri,
  definition,
}: {
  readonly root: string;
  readonly client: Pick<ReturnType<typeof createLspClient>, 'documents' | 'connection'>;
  readonly callerUri: string;
  readonly definition: Awaited<ReturnType<typeof openLiveProject>>['definition'];
}) {
  await client.documents.edit(definition.uri, {
    content: '# Edited docs\n# $1: edited\nz.live() { print "$1" }\n',
  });
  await client.documents.edit(callerUri, { content: 'z.live ' });

  const extra = path.join(root, 'extra.zsh');
  fs.writeFileSync(extra, 'z.extra() { : }\n');
  fs.writeFileSync(definition.filename, 'z.saved() { : }\n');
  await client.documents.save(definition.uri);
  await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
    changes: [{ uri: pathToFileURL(extra).href, type: FileChangeType.Created }],
  });
  await client.documents.edit(callerUri, { content: 'z.' });

  return extra;
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('開いた文書の関数情報を更新する場合', () => {
    test('未保存の補完説明と直後の編集に対応したhover・署名を返す', async () => {
      const { client, callerUri, definition, live } = await openLiveProject();
      const definitionUri = definition.uri;

      const resolved = await LspTimeout.request(
        client.connection.sendRequest(CompletionResolveRequest.type, live),
      );

      expect(resolved.detail).toBe('functions.zsh:3');
      expect(resolved.documentation).toMatchObject({
        value: expect.stringContaining('Live docs'),
      });
      expect(resolved.documentation).toMatchObject({
        value: expect.stringContaining('- `$1:` unsaved'),
      });

      await client.documents.edit(callerUri, { content: 'z.live' });
      await client.documents.edit(definitionUri, {
        content: '# Edited docs\n# $1: edited\nz.live() { print "$1" }\n',
      });
      const hovered = await LspTimeout.request(
        client.connection.sendRequest(HoverRequest.type, {
          textDocument: { uri: callerUri },
          position: { line: 0, character: 4 },
        }),
      );

      expect(hovered).toMatchObject({
        contents: { value: expect.stringContaining('Edited docs') },
      });

      await client.documents.edit(callerUri, { content: 'z.live ' });
      const signature = await LspTimeout.request(
        client.connection.sendRequest(SignatureHelpRequest.type, {
          textDocument: { uri: callerUri },
          position: { line: 0, character: 7 },
        }),
      );

      expect(signature).toMatchObject({
        signatures: [{ parameters: [{ documentation: { value: 'edited' } }] }],
      });
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('保存・終了・監視イベントでディスクと同期する場合', () => {
    test('開いた文書を保存後も優先し、終了後にdiskと監視結果を反映する', async () => {
      const project = await openLiveProject();
      const extra = await saveLiveProject(project);
      const { root, client, callerUri, definition, live } = project;

      expect(await client.documents.completions(callerUri)).toMatchObject([
        { label: 'z.extra' },
        { label: 'z.live' },
      ]);

      await client.documents.close(definition.uri);

      expect(await client.documents.completions(callerUri)).toMatchObject([
        { label: 'z.extra' },
        { label: 'z.saved' },
      ]);
      const stale = await LspTimeout.request(
        client.connection.sendRequest(CompletionResolveRequest.type, live),
      );

      expect(stale.documentation).toBeUndefined();

      fs.unlinkSync(extra);
      const watched = path.join(root, 'watched.zsh');
      fs.writeFileSync(watched, 'z.watched() { : }\n');
      await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [
          { uri: pathToFileURL(extra).href, type: FileChangeType.Deleted },
          { uri: pathToFileURL(watched).href, type: FileChangeType.Created },
        ],
      });

      expect(await client.documents.completions(callerUri)).toMatchObject([
        { label: 'z.saved' },
        { label: 'z.watched' },
      ]);
      const diagnostic = await LspTimeout.request(
        client.connection.sendRequest(DocumentDiagnosticRequest.type, {
          textDocument: { uri: callerUri },
        }),
      );

      expect(diagnostic).toMatchObject({ kind: 'full', items: expect.any(Array) });
      await DiagnosticFixture.waitForRefresh(client.trace);
      expect(client.trace.registrations()).toEqual(['workspace/didChangeWatchedFiles']);
    });
  });
});
