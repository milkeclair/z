import fs from 'node:fs';
import path from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  ConfigurationRequest,
  DidChangeConfigurationNotification,
} from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

type ConfigurationResponse = unknown[] | Promise<unknown[]>;

/** 設定要求が来た時点の応答と、要求回数をテストから制御する。 */
function configurationSource(
  connection: ReturnType<typeof createLspClient>['connection'],
  {
    initial,
    expected,
  }: {
    readonly initial: ConfigurationResponse;
    readonly expected?: readonly { readonly section: string; readonly scopeUri?: string }[];
  },
) {
  const exchange: { response: ConfigurationResponse; requestCount: number } = {
    response: initial,
    requestCount: 0,
  };
  connection.onRequest(ConfigurationRequest.type, (params) => {
    if (expected) {
      expect(params.items).toEqual(expected);
    }

    exchange.requestCount += 1;

    return exchange.response;
  });

  return {
    async change(response: ConfigurationResponse, settings: unknown = null) {
      exchange.response = response;
      await connection.sendNotification(DidChangeConfigurationNotification.type, { settings });
    },
    requests() {
      return exchange.requestCount;
    },
  };
}

function configurationProject(content: string): string {
  const root = createProjectDirectory();
  fs.writeFileSync(path.join(root, 'functions.zsh'), content);

  return root;
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('プロジェクトの設定を同期する場合', () => {
    test('workspaceのない接続は設定変更で解析対象を切り替える', async () => {
      const first = configurationProject('z.first() { : }\n');
      const second = configurationProject('z.second() { : }\n');
      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();

      try {
        await client.initialize({
          projectRoot: first,
          capabilities: { diagnosticRefresh: false },
          includeWorkspace: false,
        });
        await client.documents.open(uri, 'z.');

        expect(await client.documents.completions(uri)).toMatchObject([{ label: 'z.first' }]);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: { 'z-ls': { zPath: second } },
        });

        expect(await client.documents.completions(uri)).toMatchObject([{ label: 'z.second' }]);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: { 'z-ls': { zPath: '' } },
        });

        expect(await client.documents.completions(uri)).toEqual([]);
      } finally {
        await client.close();
      }
    });

    test('pull方式の設定変更では通知された値ではなく実際の設定を問い合わせる', async () => {
      const first = configurationProject('z.first() { : }\n');
      const second = configurationProject('z.second() { : }\n');
      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();
      const fixture = configurationSource(client.connection, {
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
        await expect
          .poll(() => client.trace.registrations)
          .toContain('workspace/didChangeConfiguration');
        expect(await client.documents.completions(uri)).toMatchObject([{ label: 'z.first' }]);

        await fixture.change([{ zPath: second }], { 'z-ls': { zPath: first } });

        await expect
          .poll(client.documents.completions.bind(client.documents, uri, 2))
          .toMatchObject([{ label: 'z.second' }]);
      } finally {
        await client.close();
      }
    });

    test('workspaceの設定を問い合わせ、補完の表示設定だけを更新する', async () => {
      const root = configurationProject('z.open() { : }\nz._private() { : }\n');
      const fallback = configurationProject('z.elsewhere() { : }\n');
      const uri = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const client = createLspClient();
      const fixture = configurationSource(client.connection, {
        initial: [{ zPath: fallback, completion: { showPrivateFunctions: true } }],
        expected: [{ section: 'z-ls', scopeUri: pathToFileURL(root).href }],
      });

      try {
        await client.initialize({
          projectRoot: root,
          capabilities: { diagnosticRefresh: false, configuration: true },
        });
        await client.documents.open(uri, 'z.');
        await expect
          .poll(async () =>
            (await client.documents.completions(uri)).map((item) => item.label).toSorted(),
          )
          .toEqual(['z._private', 'z.open']);

        await fixture.change([{ zPath: fallback, completion: { showPrivateFunctions: false } }]);

        await expect
          .poll(client.documents.completions.bind(client.documents, uri, 2))
          .toMatchObject([{ label: 'z.open' }]);
      } finally {
        await client.close();
      }
    });

    test('遅れて返された以前の設定応答を最新の解析ルートに反映しない', async () => {
      const first = configurationProject('z.first() { : }\n');
      const second = configurationProject('z.second() { : }\n');
      const latest = configurationProject('z.latest() { : }\n');

      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();
      const late = Promise.withResolvers<unknown[]>();
      const fixture = configurationSource(client.connection, {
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
        await expect
          .poll(client.documents.completions.bind(client.documents, uri, 2))
          .toMatchObject([{ label: 'z.latest' }]);

        late.resolve([{ zPath: second }]);
        await setImmediate();

        expect(await client.documents.completions(uri)).toMatchObject([{ label: 'z.latest' }]);
      } finally {
        late.resolve([{ zPath: second }]);
        await client.close();
      }
    });
  });
});
