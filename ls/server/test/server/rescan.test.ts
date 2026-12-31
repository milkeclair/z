import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  DidChangeConfigurationNotification,
  WorkspaceDiagnosticRequest,
} from 'vscode-languageserver/node';
import { DiagnosticFixture } from './diagnosticFixture';
import { createPeriodicClient } from './periodicClient';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

/** 定期走査を観測する接続で呼び出し文書を開き、最初の解析を終える。 */
async function openPeriodicProject(
  root: string,
  settings: {
    readonly capabilities: { readonly diagnosticRefresh: boolean };
    readonly includeWorkspace?: boolean;
  },
) {
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  const { client, ticks } = createPeriodicClient(root);
  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, ...settings });
  await client.documents.open(caller, 'z.');
  await client.documents.completions(caller);
  expect(client.trace.registrations()).toEqual([]);

  return { client, caller, ticks };
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('ファイルの変更通知が届かない場合', () => {
    test('定期走査で通知されなかったdiskの追加・変更・削除・renameと診断を同期する', async () => {
      const root = createProjectDirectory();
      const first = path.join(root, 'first.zsh');
      const added = path.join(root, 'added.zsh');
      const renamed = path.join(root, 'renamed.zsh');
      fs.writeFileSync(first, 'z.original() { : }\n');
      const { client, caller, ticks } = await openPeriodicProject(root, {
        capabilities: { diagnosticRefresh: true },
      });

      await expect.poll(ticks, { timeout: 1500 }).toBeGreaterThan(0);
      fs.writeFileSync(first, 'z.changed() { : }\n');
      fs.writeFileSync(added, 'z.added() { : }\nfixture_periodic_unknown\n');
      const before = ticks();

      await expect.poll(ticks).toBeGreaterThan(before);
      expect(await client.documents.completions(caller)).toMatchObject([
        { label: 'z.added' },
        { label: 'z.changed' },
      ]);
      fs.renameSync(added, renamed);
      fs.unlinkSync(first);
      const moved = ticks();

      await expect.poll(ticks).toBeGreaterThan(moved);
      expect(await client.documents.completions(caller)).toMatchObject([{ label: 'z.added' }]);
      const workspace = await LspTimeout.request(
        client.connection.sendRequest(WorkspaceDiagnosticRequest.type, { previousResultIds: [] }),
      );

      expect(
        DiagnosticFixture.reportAt(workspace.items, pathToFileURL(renamed).href),
      ).toMatchObject({ version: null, items: [{ code: 'undefined-command' }] });
      expect(workspace.items).not.toContainEqual(
        expect.objectContaining({ uri: pathToFileURL(first).href }),
      );
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('未保存の文書を走査する場合', () => {
    test('定期走査中も未保存bufferを優先し、closeで更新後のdiskへ戻す', async () => {
      const root = createProjectDirectory();
      const filename = path.join(root, 'definition.zsh');
      const uri = pathToFileURL(filename).href;
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      fs.writeFileSync(filename, 'z.disk() { : }\n');
      const { client, ticks } = createPeriodicClient(root);

      try {
        await client.initialize({ projectRoot: root, capabilities: { diagnosticRefresh: true } });
        await client.documents.open(uri, '# Unsaved docs\nz.live() { : }\n');
        await client.documents.open(caller, 'z.');
        await client.documents.completions(caller);
        fs.writeFileSync(filename, 'z.saved() { : }\n');
        const before = ticks();

        await expect.poll(ticks).toBeGreaterThan(before);
        expect(await client.documents.completions(caller)).toMatchObject([{ label: 'z.live' }]);
        await client.documents.close(uri);

        expect(await client.documents.completions(caller)).toMatchObject([{ label: 'z.saved' }]);
      } finally {
        await client.close();
      }
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('走査対象の設定を変える場合', () => {
    test('定期走査は設定変更後のrootを参照し、project未選択なら走査を休止する', async () => {
      const first = createProjectDirectory();
      const second = createProjectDirectory();
      fs.writeFileSync(path.join(first, 'first.zsh'), 'z.first() { : }\n');
      fs.writeFileSync(path.join(second, 'second.zsh'), 'z.second() { : }\n');
      const { client, caller, ticks } = await openPeriodicProject(first, {
        capabilities: { diagnosticRefresh: false },
        includeWorkspace: false,
      });

      await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
        settings: { 'z-ls': { zPath: second } },
      });
      await client.documents.completions(caller);
      fs.writeFileSync(path.join(second, 'new.zsh'), 'z.new() { : }\n');
      const before = ticks();

      await expect.poll(ticks).toBeGreaterThan(before);
      expect(await client.documents.completions(caller)).toMatchObject([
        { label: 'z.new' },
        { label: 'z.second' },
      ]);
      await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
        settings: { 'z-ls': { zPath: '' } },
      });
      await client.documents.completions(caller);
      const empty = ticks();

      await expect.poll(ticks).toBeGreaterThan(empty);
      expect(await client.documents.completions(caller)).toEqual([]);
    });
  });
});
