import fs from 'node:fs';
import path from 'node:path';
import { setImmediate, setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  CompletionResolveRequest,
  ConfigurationRequest,
  DefinitionRequest,
  DidChangeConfigurationNotification,
  DidChangeWatchedFilesNotification,
  DidCloseTextDocumentNotification,
  DidSaveTextDocumentNotification,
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
    respond(response: ConfigurationResponse) {
      exchange.response = response;
    },
    requests() {
      return exchange.requestCount;
    },
  };
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('プロジェクトと文書を同期する場合', () => {
    test('workspaceのない接続は設定変更で解析対象を切り替える', async () => {
      const first = createProjectDirectory();
      const second = createProjectDirectory();
      fs.writeFileSync(path.join(first, 'functions.zsh'), 'z.first() { : }\n');
      fs.writeFileSync(path.join(second, 'functions.zsh'), 'z.second() { : }\n');
      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();

      try {
        await client.initialize({
          projectRoot: first,
          supportsRefresh: false,
          includeWorkspace: false,
        });
        await client.open(uri, 'z.');

        expect(await client.items(uri)).toMatchObject([{ label: 'z.first' }]);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: { 'z-ls': { zPath: second } },
        });

        expect(await client.items(uri)).toMatchObject([{ label: 'z.second' }]);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: { 'z-ls': { zPath: '' } },
        });

        expect(await client.items(uri)).toEqual([]);
      } finally {
        await client.close();
      }
    });

    test('pull方式の設定変更では通知された値ではなく実際の設定を問い合わせる', async () => {
      const first = createProjectDirectory();
      const second = createProjectDirectory();
      fs.writeFileSync(path.join(first, 'functions.zsh'), 'z.first() { : }\n');
      fs.writeFileSync(path.join(second, 'functions.zsh'), 'z.second() { : }\n');
      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();
      const fixture = configurationSource(client.connection, {
        initial: [{ zPath: first }],
        expected: [{ section: 'z-ls' }],
      });

      try {
        await client.initialize({
          projectRoot: first,
          supportsRefresh: false,
          supportsConfiguration: true,
          includeWorkspace: false,
        });
        await client.open(uri, 'z.');
        await expect.poll(() => client.registrations).toContain('workspace/didChangeConfiguration');
        expect(await client.items(uri)).toMatchObject([{ label: 'z.first' }]);

        fixture.respond([{ zPath: second }]);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: { 'z-ls': { zPath: first } },
        });

        await expect.poll(client.items.bind(client, uri, 2)).toMatchObject([{ label: 'z.second' }]);
      } finally {
        await client.close();
      }
    });

    test('workspaceの設定を問い合わせ、補完の表示設定だけを更新する', async () => {
      const root = createProjectDirectory();
      const fallback = createProjectDirectory();
      fs.writeFileSync(path.join(root, 'functions.zsh'), 'z.open() { : }\nz._private() { : }\n');
      fs.writeFileSync(path.join(fallback, 'functions.zsh'), 'z.elsewhere() { : }\n');
      const uri = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const client = createLspClient();
      const fixture = configurationSource(client.connection, {
        initial: [{ zPath: fallback, completion: { showPrivateFunctions: true } }],
        expected: [{ section: 'z-ls', scopeUri: pathToFileURL(root).href }],
      });

      try {
        await client.initialize({
          projectRoot: root,
          supportsRefresh: false,
          supportsConfiguration: true,
        });
        await client.open(uri, 'z.');
        await expect
          .poll(async () => (await client.items(uri)).map((item) => item.label).toSorted())
          .toEqual(['z._private', 'z.open']);

        fixture.respond([{ zPath: fallback, completion: { showPrivateFunctions: false } }]);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: null,
        });

        await expect.poll(client.items.bind(client, uri, 2)).toMatchObject([{ label: 'z.open' }]);
      } finally {
        await client.close();
      }
    });

    test('遅れて返された以前の設定応答を最新の解析ルートに反映しない', async () => {
      const first = createProjectDirectory();
      const second = createProjectDirectory();
      const latest = createProjectDirectory();
      fs.writeFileSync(path.join(first, 'functions.zsh'), 'z.first() { : }\n');
      fs.writeFileSync(path.join(second, 'functions.zsh'), 'z.second() { : }\n');
      fs.writeFileSync(path.join(latest, 'functions.zsh'), 'z.latest() { : }\n');
      const uri = pathToFileURL(path.join(first, 'caller.zsh')).href;
      const client = createLspClient();
      const late = Promise.withResolvers<unknown[]>();
      const fixture = configurationSource(client.connection, {
        initial: [{ zPath: first }],
      });

      try {
        await client.initialize({
          projectRoot: first,
          supportsRefresh: false,
          supportsConfiguration: true,
          includeWorkspace: false,
        });
        await client.open(uri, 'z.');
        await expect.poll(fixture.requests).toBeGreaterThan(0);
        const before = fixture.requests();

        fixture.respond(late.promise);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: null,
        });
        await expect.poll(fixture.requests).toBeGreaterThan(before);

        fixture.respond([{ zPath: latest }]);
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: null,
        });
        await expect.poll(client.items.bind(client, uri, 2)).toMatchObject([{ label: 'z.latest' }]);

        late.resolve([{ zPath: second }]);
        await setImmediate();

        expect(await client.items(uri)).toMatchObject([{ label: 'z.latest' }]);
      } finally {
        late.resolve([{ zPath: second }]);
        await client.close();
      }
    });

    test('文書イベントを処理し、編集直後の関数・文書情報とdiskの復元を返す', async () => {
      const root = createProjectDirectory();
      const definition = path.join(root, 'functions.zsh');
      const definitionUri = pathToFileURL(definition).href;
      const callerUri = pathToFileURL(path.join(root, 'caller.zsh')).href;
      fs.writeFileSync(definition, '# Disk docs\n# $1: disk\nz.disk() { print "$1" }\n');
      const client = createLspClient();

      try {
        const initialized = await client.initialize({ projectRoot: root, supportsRefresh: true });

        expect(initialized.capabilities.textDocumentSync).toMatchObject({ save: true });
        await client.open(callerUri, 'z.');

        expect(await client.items(callerUri)).toContainEqual(
          expect.objectContaining({ label: 'z.disk' }),
        );

        await client.open(definitionUri, '# Live docs\n# $1: unsaved\nz.live() { print "$1" }\n');
        const items = await client.items(callerUri);

        expect(items).toContainEqual(expect.objectContaining({ label: 'z.live' }));
        expect(items).not.toContainEqual(expect.objectContaining({ label: 'z.disk' }));
        const live = CompletionFixture.atLabel(items, 'z.live');

        if (!live) {
          throw new Error('live completion required');
        }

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

        await client.edit(callerUri, { content: 'z.live' });
        await client.edit(definitionUri, {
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

        await client.edit(callerUri, { content: 'z.live ' });
        const signature = await LspTimeout.request(
          client.connection.sendRequest(SignatureHelpRequest.type, {
            textDocument: { uri: callerUri },
            position: { line: 0, character: 7 },
          }),
        );

        expect(signature).toMatchObject({
          signatures: [{ parameters: [{ documentation: { value: 'edited' } }] }],
        });

        const extra = path.join(root, 'extra.zsh');
        fs.writeFileSync(extra, 'z.extra() { : }\n');
        fs.writeFileSync(definition, 'z.saved() { : }\n');
        await client.connection.sendNotification(DidSaveTextDocumentNotification.type, {
          textDocument: { uri: definitionUri },
        });
        await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
          changes: [{ uri: pathToFileURL(extra).href, type: FileChangeType.Created }],
        });
        await client.edit(callerUri, { content: 'z.' });

        expect(await client.items(callerUri)).toMatchObject([
          { label: 'z.extra' },
          { label: 'z.live' },
        ]);

        await client.connection.sendNotification(DidCloseTextDocumentNotification.type, {
          textDocument: { uri: definitionUri },
        });

        expect(await client.items(callerUri)).toMatchObject([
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

        expect(await client.items(callerUri)).toMatchObject([
          { label: 'z.saved' },
          { label: 'z.watched' },
        ]);
        const diagnostic = await LspTimeout.request(
          client.connection.sendRequest(DocumentDiagnosticRequest.type, {
            textDocument: { uri: callerUri },
          }),
        );

        expect(diagnostic).toMatchObject({ kind: 'full', items: expect.any(Array) });
        await DiagnosticFixture.waitForRefresh(client);
        expect(client.registrations).toEqual(['workspace/didChangeWatchedFiles']);
      } finally {
        await client.close();
      }
    });

    test('一般名の新規buffer・workspace境界と任意capabilityのないクライアントを扱う', async () => {
      const root = createProjectDirectory();
      const uri = pathToFileURL(path.join(root, 'new.zsh')).href;
      const outside = pathToFileURL(path.join(path.dirname(root), 'outside.zsh')).href;
      const client = createLspClient();

      try {
        await client.initialize({ projectRoot: root, supportsRefresh: false });
        await client.open(uri, '# New docs\ngreet() { : }\n');
        await client.open(outside, 'z.outside() { : }\n');
        await client.edit(uri, { content: 'gre\n# New docs\ngreet() { : }\n' });
        const items = await client.items(uri, 3);

        expect(items).toMatchObject([{ label: 'greet' }]);
        expect(items[0].textEdit).toMatchObject({
          range: {
            start: { line: 0, character: 0 },
            end: { line: 0, character: 3 },
          },
          newText: 'greet',
        });
        const hovered = await LspTimeout.request(
          client.connection.sendRequest(HoverRequest.type, {
            textDocument: { uri },
            position: { line: 0, character: 2 },
          }),
        );
        const resolved = await LspTimeout.request(
          client.connection.sendRequest(CompletionResolveRequest.type, items[0]),
        );

        expect(resolved.documentation).toMatchObject({
          value: expect.stringContaining('New docs'),
        });
        expect(hovered).toBeNull();
        await client.edit(uri, { content: 'greet\n# New docs\ngreet() { : }\n' });
        const fullHover = await LspTimeout.request(
          client.connection.sendRequest(HoverRequest.type, {
            textDocument: { uri },
            position: { line: 0, character: 2 },
          }),
        );

        expect(fullHover).toMatchObject({
          contents: { value: expect.stringContaining('New docs') },
        });
        await client.connection.sendNotification(DidChangeConfigurationNotification.type, {
          settings: {
            'z-ls': {
              zPath: path.join(root, 'ignored'),
              completion: { showPrivateFunctions: true },
            },
          },
        });

        expect(await client.items(uri, 3)).toMatchObject([{ label: 'greet' }]);
        const refreshObservationMs = 650;

        await setTimeout(refreshObservationMs);

        expect(client.registrations).toEqual([]);
        expect(client.refreshRequests).toEqual([]);
      } finally {
        await client.close();
      }
    });

    test('一般名の呼び出し・複数行引数・正確な定義位置を実サーバーで返す', async () => {
      const root = createProjectDirectory();
      const definition = path.join(root, '日本語 name.zsh');
      const definitionUri = pathToFileURL(definition).href;
      fs.writeFileSync(
        definition,
        '# Greeting\n# $1: first\n# $2: second\n  function greet { : }\n',
      );
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const client = createLspClient();

      try {
        await client.initialize({ projectRoot: root, supportsRefresh: false });
        await client.open(caller, 'greet "hello\nworld" ');
        const signature = await LspTimeout.request(
          client.connection.sendRequest(SignatureHelpRequest.type, {
            textDocument: { uri: caller },
            position: { line: 1, character: 7 },
          }),
        );

        expect(signature).toMatchObject({
          activeParameter: 1,
          signatures: [
            {
              parameters: [
                { documentation: { value: 'first' } },
                { documentation: { value: 'second' } },
              ],
            },
          ],
        });
        const location = await LspTimeout.request(
          client.connection.sendRequest(DefinitionRequest.type, {
            textDocument: { uri: caller },
            position: { line: 0, character: 2 },
          }),
        );

        expect(location).toEqual({
          uri: definitionUri,
          range: {
            start: { line: 3, character: 11 },
            end: { line: 3, character: 16 },
          },
        });

        for (const [version, text] of [
          'print "greet"',
          '# greet',
          'print > greet',
          'builtin greet',
        ].entries()) {
          await client.edit(caller, { content: text, version: version + 2 });
          const character = text.indexOf('greet') + 2;

          expect(
            await LspTimeout.request(
              client.connection.sendRequest(DefinitionRequest.type, {
                textDocument: { uri: caller },
                position: { line: 0, character },
              }),
            ),
          ).toBeNull();
          expect(
            await LspTimeout.request(
              client.connection.sendRequest(HoverRequest.type, {
                textDocument: { uri: caller },
                position: { line: 0, character },
              }),
            ),
          ).toBeNull();
        }

        await client.edit(caller, { content: 'print "$(greet x )"', version: 7 });

        expect(
          await LspTimeout.request(
            client.connection.sendRequest(SignatureHelpRequest.type, {
              textDocument: { uri: caller },
              position: { line: 0, character: 17 },
            }),
          ),
        ).toMatchObject({ activeParameter: 1 });
      } finally {
        await client.close();
      }
    });

    test('watcher未対応なら文書編集時に全走査する', async () => {
      const root = createProjectDirectory();
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const client = createLspClient({ rejectWatchRegistration: false });

      try {
        await client.initialize({
          projectRoot: root,
          supportsRefresh: false,
          includeWorkspace: true,
        });
        await client.open(caller, 'gre');
        await client.items(caller, 3);
        fs.writeFileSync(path.join(root, 'added.zsh'), 'greet() { : }\n');
        await client.edit(caller, { content: 'gree' });

        expect(await client.items(caller, 4)).toMatchObject([{ label: 'greet' }]);
        fs.unlinkSync(path.join(root, 'added.zsh'));
        await client.edit(caller, { content: 'gre' });

        expect(await client.items(caller, 3)).toEqual([]);
        expect(client.registrations).toEqual([]);
      } finally {
        await client.close();
      }
    });

    test('watcher登録を拒否されたら文書編集時に全走査する', async () => {
      const root = createProjectDirectory();
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const client = createLspClient({ rejectWatchRegistration: true });

      try {
        await client.initialize({
          projectRoot: root,
          supportsRefresh: true,
          includeWorkspace: true,
        });
        await client.open(caller, 'gre');
        await client.items(caller, 3);
        fs.writeFileSync(path.join(root, 'added.zsh'), 'greet() { : }\n');
        await client.edit(caller, { content: 'gree' });

        expect(await client.items(caller, 4)).toMatchObject([{ label: 'greet' }]);
        fs.unlinkSync(path.join(root, 'added.zsh'));
        await client.edit(caller, { content: 'gre' });

        expect(await client.items(caller, 3)).toEqual([]);
        expect(client.registrations).toEqual(['workspace/didChangeWatchedFiles']);
      } finally {
        await client.close();
      }
    });

    test('workspaceがなければ文書編集時に全走査する', async () => {
      const root = createProjectDirectory();
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const client = createLspClient({ rejectWatchRegistration: false });

      try {
        await client.initialize({
          projectRoot: root,
          supportsRefresh: true,
          includeWorkspace: false,
        });
        await client.open(caller, 'gre');
        await client.items(caller, 3);
        fs.writeFileSync(path.join(root, 'added.zsh'), 'greet() { : }\n');
        await client.edit(caller, { content: 'gree' });

        expect(await client.items(caller, 4)).toMatchObject([{ label: 'greet' }]);
        fs.unlinkSync(path.join(root, 'added.zsh'));
        await client.edit(caller, { content: 'gre' });

        expect(await client.items(caller, 3)).toEqual([]);
        expect(client.registrations).toEqual(['workspace/didChangeWatchedFiles']);
      } finally {
        await client.close();
      }
    });

    test('watcher利用時は編集で未知のdiskを走査せず、通知・save・closeで対象だけ反映する', async () => {
      const root = createProjectDirectory();
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      const definition = path.join(root, 'a.zsh');
      const uri = pathToFileURL(definition).href;
      const client = createLspClient();

      try {
        await client.initialize({ projectRoot: root, supportsRefresh: true });
        await client.open(caller, 'z.');
        await client.items(caller);

        // 登録後の更新を確認し、差分更新の経路に入ったことを確かめる。
        await DiagnosticFixture.waitForRefresh(client);
        fs.writeFileSync(definition, 'z.disk() { : }\n');
        await client.edit(caller, { content: 'z.d' });

        expect(await client.items(caller, 3)).toEqual([]);
        await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
          changes: [{ uri, type: FileChangeType.Created }],
        });

        expect(await client.items(caller, 3)).toMatchObject([{ label: 'z.disk' }]);
        await client.open(uri, 'z.live() { : }\n');
        await client.edit(caller, { content: 'z.' });

        expect(await client.items(caller)).toMatchObject([{ label: 'z.live' }]);
        fs.writeFileSync(definition, 'z.saved() { : }\n');
        await client.connection.sendNotification(DidSaveTextDocumentNotification.type, {
          textDocument: { uri },
        });

        expect(await client.items(caller)).toMatchObject([{ label: 'z.live' }]);
        fs.unlinkSync(definition);
        await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
          changes: [
            { uri, type: FileChangeType.Deleted },
            { uri: 'untitled:ignored.zsh', type: FileChangeType.Created },
          ],
        });

        expect(await client.items(caller)).toMatchObject([{ label: 'z.live' }]);
        await client.connection.sendNotification(DidCloseTextDocumentNotification.type, {
          textDocument: { uri },
        });

        expect(await client.items(caller)).toEqual([]);
      } finally {
        await client.close();
      }
    });
  });
});
