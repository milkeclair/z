import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  DidChangeConfigurationNotification,
  WorkspaceDiagnosticRequest,
} from 'vscode-languageserver/node';
import { createPeriodicClient } from './periodicClient';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('定期走査と監視通知を処理する場合', () => {
    test('定期走査で通知されなかったdiskの追加・変更・削除・renameと診断を同期する', async () => {
      const root = createProjectDirectory();
      const first = path.join(root, 'first.zsh');
      const added = path.join(root, 'added.zsh');
      const renamed = path.join(root, 'renamed.zsh');
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      fs.writeFileSync(first, 'z.original() { : }\n');
      const { client, ticks } = createPeriodicClient(root);

      try {
        await client.initialize({ projectRoot: root, supportsRefresh: true });
        await client.documents.open(caller, 'z.');
        await client.documents.completions(caller);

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
          workspace.items.find((item) => item.uri === pathToFileURL(renamed).href),
        ).toMatchObject({ version: null, items: [{ code: 'undefined-command' }] });
        expect(workspace.items).not.toContainEqual(
          expect.objectContaining({ uri: pathToFileURL(first).href }),
        );
      } finally {
        await client.close();
      }
    });

    test('定期走査中も未保存bufferを優先し、closeで更新後のdiskへ戻す', async () => {
      const root = createProjectDirectory();
      const filename = path.join(root, 'definition.zsh');
      const uri = pathToFileURL(filename).href;
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      fs.writeFileSync(filename, 'z.disk() { : }\n');
      const { client, ticks } = createPeriodicClient(root);

      try {
        await client.initialize({ projectRoot: root, supportsRefresh: true });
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

    test('定期走査は設定変更後のrootを参照し、project未選択なら走査を休止する', async () => {
      const first = createProjectDirectory();
      const second = createProjectDirectory();
      fs.writeFileSync(path.join(first, 'first.zsh'), 'z.first() { : }\n');
      fs.writeFileSync(path.join(second, 'second.zsh'), 'z.second() { : }\n');
      const caller = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const { client, ticks } = createPeriodicClient(first);

      try {
        await client.initialize({
          projectRoot: first,
          supportsRefresh: false,
          includeWorkspace: false,
        });
        await client.documents.open(caller, 'z.');
        await client.documents.completions(caller);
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
      } finally {
        await client.close();
      }
    });
  });
});
