import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import { DidChangeWatchedFilesNotification, FileChangeType } from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { DiagnosticFixture } from './diagnosticFixture';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

/** 差分監視を利用できない時も編集を契機にディスクの追加・削除が反映される契約。 */
async function expectFallbackScan({
  supportsWatchRegistration,
  includeWorkspace,
  rejectWatchRegistration,
  expectedRegistrations,
}: {
  readonly supportsWatchRegistration: boolean;
  readonly includeWorkspace: boolean;
  readonly rejectWatchRegistration: boolean;
  readonly expectedRegistrations: readonly string[];
}): Promise<void> {
  const root = createProjectDirectory();
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  const added = path.join(root, 'added.zsh');
  const client = createLspClient({ rejectWatchRegistration });

  const originalPrefix = 'gre';
  const editedPrefix = 'gree';

  try {
    await client.initialize({
      projectRoot: root,
      capabilities: { diagnosticRefresh: true, watchRegistration: supportsWatchRegistration },
      includeWorkspace,
    });
    await client.documents.open(caller, originalPrefix);
    await client.documents.completions(caller, originalPrefix.length);
    fs.writeFileSync(added, 'greet() { : }\n');
    await client.documents.edit(caller, { content: editedPrefix });

    expect(await client.documents.completions(caller, editedPrefix.length)).toMatchObject([
      { label: 'greet' },
    ]);
    fs.unlinkSync(added);
    await client.documents.edit(caller, { content: originalPrefix });

    expect(await client.documents.completions(caller, originalPrefix.length)).toEqual([]);
    expect(client.trace.registrations()).toEqual(expectedRegistrations);
  } finally {
    await client.close();
  }
}

/** 差分監視の登録確認を済ませてから、対象の文書とファイルを操作する。 */
async function openWatchedCaller() {
  const root = createProjectDirectory();
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  const definition = path.join(root, 'a.zsh');
  const uri = pathToFileURL(definition).href;
  const client = createLspClient();

  onTestFinished(client.close);
  await client.initialize({
    projectRoot: root,
    capabilities: { diagnosticRefresh: true, watchRegistration: true },
  });
  await client.documents.open(caller, 'z.');
  await client.documents.completions(caller);

  // 登録後の更新を確認し、差分更新の経路に入ったことを確かめる。
  await DiagnosticFixture.waitForRefresh(client.trace);

  return { caller, definition, uri, client };
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('差分監視を利用できない場合', () => {
    test('watcher未対応なら文書編集時に全走査する', async () => {
      await expectFallbackScan({
        supportsWatchRegistration: false,
        includeWorkspace: true,
        rejectWatchRegistration: false,
        expectedRegistrations: [],
      });
    });

    test('watcher登録を拒否されたら文書編集時に全走査する', async () => {
      await expectFallbackScan({
        supportsWatchRegistration: true,
        includeWorkspace: true,
        rejectWatchRegistration: true,
        expectedRegistrations: ['workspace/didChangeWatchedFiles'],
      });
    });

    test('workspaceがなければ文書編集時に全走査する', async () => {
      await expectFallbackScan({
        supportsWatchRegistration: true,
        includeWorkspace: false,
        rejectWatchRegistration: false,
        expectedRegistrations: ['workspace/didChangeWatchedFiles'],
      });
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('差分監視を利用できる場合', () => {
    test('watcher利用時は編集で未知のdiskを走査せず、通知・save・closeで対象だけ反映する', async () => {
      const { caller, definition, uri, client } = await openWatchedCaller();

      fs.writeFileSync(definition, 'z.disk() { : }\n');
      const prefix = 'z.d';
      await client.documents.edit(caller, { content: prefix });

      expect(await client.documents.completions(caller, prefix.length)).toEqual([]);
      await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [{ uri, type: FileChangeType.Created }],
      });

      expect(await client.documents.completions(caller, prefix.length)).toMatchObject([
        { label: 'z.disk' },
      ]);
      await client.documents.open(uri, 'z.live() { : }\n');
      await client.documents.edit(caller, { content: 'z.' });

      expect(await client.documents.completions(caller)).toMatchObject([{ label: 'z.live' }]);
      fs.writeFileSync(definition, 'z.saved() { : }\n');
      await client.documents.save(uri);

      expect(await client.documents.completions(caller)).toMatchObject([{ label: 'z.live' }]);
      fs.unlinkSync(definition);
      await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [
          { uri, type: FileChangeType.Deleted },
          { uri: 'untitled:ignored.zsh', type: FileChangeType.Created },
        ],
      });

      expect(await client.documents.completions(caller)).toMatchObject([{ label: 'z.live' }]);
      await client.documents.close(uri);

      expect(await client.documents.completions(caller)).toEqual([]);
    });
  });
});
