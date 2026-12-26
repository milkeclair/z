import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  DefinitionRequest,
  DidChangeConfigurationNotification,
  HoverRequest,
  WorkspaceDiagnosticRequest,
} from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

function projectWithSource(content: string) {
  const root = createProjectDirectory();
  const filename = path.join(root, 'functions.zsh');
  fs.writeFileSync(filename, content);

  return { root, uri: pathToFileURL(filename).href };
}

async function openLibraryProject() {
  const workspace = projectWithSource('# Workspace docs\nz.local() { : }\n');
  const library = projectWithSource(
    '# Library docs\nz.library() { : }\n# Shadowed\nz.local() { : }\n',
  );
  const uri = pathToFileURL(path.join(workspace.root, 'caller.zsh')).href;
  const client = createLspClient();
  onTestFinished(client.close);
  await client.initialize({
    projectRoot: workspace.root,
    zPath: library.root,
    capabilities: { diagnosticRefresh: true, watchRegistration: true },
  });
  await client.documents.open(uri, 'z.');

  return { client, workspace, library, uri };
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('workspaceとzPathが別の場所を指す場合', () => {
    test('両方の関数を補完し、同名の定義はworkspaceを優先する', async () => {
      const { client, workspace, library, uri } = await openLibraryProject();

      expect(await client.documents.completions(uri)).toMatchObject([
        { label: 'z.local' },
        { label: 'z.library' },
      ]);
      await client.documents.edit(uri, { content: 'z.library' });
      const params = { textDocument: { uri }, position: { line: 0, character: 4 } };
      const hover = await LspTimeout.request(
        client.connection.sendRequest(HoverRequest.type, params),
      );

      expect(hover).toMatchObject({ contents: { value: expect.stringContaining('Library docs') } });
      expect(
        await LspTimeout.request(client.connection.sendRequest(DefinitionRequest.type, params)),
      ).toMatchObject({ uri: library.uri });
      await client.documents.edit(uri, { content: 'z.local' });
      expect(
        await LspTimeout.request(client.connection.sendRequest(HoverRequest.type, params)),
      ).toMatchObject({ contents: { value: expect.stringContaining('Workspace docs') } });
      expect(
        await LspTimeout.request(client.connection.sendRequest(DefinitionRequest.type, params)),
      ).toMatchObject({ uri: workspace.uri });
    });

    test('zPathの変更で旧ライブラリを取り除き、空文字列で無効にする', async () => {
      const { client, uri } = await openLibraryProject();
      const replacement = projectWithSource('z.second() { : }\n');

      await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
        settings: { 'z-ls': { zPath: replacement.root } },
      });
      expect(await client.documents.completions(uri)).toMatchObject([
        { label: 'z.local' },
        { label: 'z.second' },
      ]);
      await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
        settings: { 'z-ls': { zPath: '' } },
      });
      expect(await client.documents.completions(uri)).toMatchObject([{ label: 'z.local' }]);
    });

    test('ライブラリの未保存編集を補完に反映し、closeでディスクに戻す', async () => {
      const { client, library, uri } = await openLibraryProject();
      await client.documents.open(library.uri, 'z.changed() { : }\n');

      expect(await client.documents.completions(uri)).toMatchObject([
        { label: 'z.local' },
        { label: 'z.changed' },
      ]);
      const report = await LspTimeout.request(
        client.connection.sendRequest(WorkspaceDiagnosticRequest.type, { previousResultIds: [] }),
      );
      expect(report.items).not.toContainEqual(expect.objectContaining({ uri: library.uri }));
      await client.documents.close(library.uri);
      expect(await client.documents.completions(uri)).toMatchObject([
        { label: 'z.local' },
        { label: 'z.library' },
      ]);
    });
  });
});
