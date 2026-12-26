import path from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import { DidChangeConfigurationNotification } from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { ConfigurationFixture } from './configurationFixture';
import { LspTimeout } from './timeouts';

/** 補完表示の順序に依存せず、設定変更後の候補名を取得する。 */
async function completionLabels(
  documents: Pick<ReturnType<typeof createLspClient>['documents'], 'completions'>,
  uri: string,
): Promise<readonly string[]> {
  return (await documents.completions(uri)).map((item) => item.label).toSorted();
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('通知だけで設定を受け取る場合', () => {
    test('workspaceのない接続は設定変更で解析対象を切り替える', async () => {
      const first = ConfigurationFixture.project('z.first() { : }\n');
      const second = ConfigurationFixture.project('z.second() { : }\n');
      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();

      try {
        await client.initialize({
          projectRoot: first,
          capabilities: { diagnosticRefresh: false },
          includeWorkspace: false,
        });
        await client.documents.open(uri, 'z.');

        expect(await completionLabels(client.documents, uri)).toEqual(['z.first']);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: { 'z-ls': { zPath: second } },
        });

        expect(await completionLabels(client.documents, uri)).toEqual(['z.second']);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: { 'z-ls': { zPath: '' } },
        });

        expect(await completionLabels(client.documents, uri)).toEqual([]);
      } finally {
        await client.close();
      }
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('workspace設定を問い合わせる場合', () => {
    test('pull方式の設定変更では通知された値ではなく実際の設定を問い合わせる', async () => {
      const first = ConfigurationFixture.project('z.first() { : }\n');
      const second = ConfigurationFixture.project('z.second() { : }\n');
      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();
      const fixture = ConfigurationFixture.source(client.connection, {
        initial: [{ zPath: first }],
        expected: [{ section: 'z-ls' }],
      });

      try {
        await client.initialize({
          projectRoot: first,
          capabilities: { diagnosticRefresh: false, configuration: true },
          includeWorkspace: false,
        });
        await client.documents.open(uri, 'z.');
        await expect.poll(client.trace.registrations).toContain('workspace/didChangeConfiguration');
        expect(await completionLabels(client.documents, uri)).toEqual(['z.first']);

        await fixture.change([{ zPath: second }], { 'z-ls': { zPath: first } });

        await expect.poll(completionLabels.bind(null, client.documents, uri)).toEqual(['z.second']);
      } finally {
        await client.close();
      }
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('補完の表示設定を更新する場合', () => {
    test('workspaceの設定を問い合わせ、補完の表示設定だけを更新する', async () => {
      const root = ConfigurationFixture.project('z.open() { : }\nz._private() { : }\n');
      const library = ConfigurationFixture.project('z.elsewhere() { : }\n');
      const uri = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const client = createLspClient();
      const fixture = ConfigurationFixture.source(client.connection, {
        initial: [{ zPath: library, completion: { showPrivateFunctions: true } }],
        expected: [{ section: 'z-ls', scopeUri: pathToFileURL(root).href }],
      });

      try {
        await client.initialize({
          projectRoot: root,
          capabilities: { diagnosticRefresh: false, configuration: true },
        });
        await client.documents.open(uri, 'z.');
        await expect
          .poll(completionLabels.bind(null, client.documents, uri))
          .toEqual(['z._private', 'z.elsewhere', 'z.open']);

        await fixture.change([{ zPath: library, completion: { showPrivateFunctions: false } }]);

        await expect
          .poll(completionLabels.bind(null, client.documents, uri))
          .toEqual(['z.elsewhere', 'z.open']);
      } finally {
        await client.close();
      }
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('設定要求の応答順が逆転する場合', () => {
    test('遅れて返された以前の設定応答を最新の解析ルートに反映しない', async () => {
      const first = ConfigurationFixture.project('z.first() { : }\n');
      const second = ConfigurationFixture.project('z.second() { : }\n');
      const latest = ConfigurationFixture.project('z.latest() { : }\n');

      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();
      const late = Promise.withResolvers<unknown[]>();
      const fixture = ConfigurationFixture.source(client.connection, {
        initial: [{ zPath: first }],
      });

      try {
        await client.initialize({
          projectRoot: first,
          capabilities: { diagnosticRefresh: false, configuration: true },
          includeWorkspace: false,
        });
        await client.documents.open(uri, 'z.');
        await expect.poll(fixture.requests).toBe(1);

        await fixture.change(late.promise);
        await expect.poll(fixture.requests).toBe(2);

        await fixture.change([{ zPath: latest }]);
        await expect.poll(completionLabels.bind(null, client.documents, uri)).toEqual(['z.latest']);

        late.resolve([{ zPath: second }]);
        await setImmediate();

        expect(await completionLabels(client.documents, uri)).toEqual(['z.latest']);
      } finally {
        late.resolve([{ zPath: second }]);
        await client.close();
      }
    });
  });
});
