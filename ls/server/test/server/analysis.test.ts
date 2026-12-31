import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  CompletionResolveRequest,
  DefinitionRequest,
  DidChangeWatchedFilesNotification,
  DocumentDiagnosticRequest,
  FileChangeType,
  HoverRequest,
  SignatureHelpRequest,
  WorkspaceDiagnosticRequest,
} from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { CompletionFixture } from './completionFixture';
import { DiagnosticFixture } from './diagnosticFixture';
import { openObservedProject } from './observedClient';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

const FirstEditVersion = 2;
const LastEditVersion = 101;
const BurstVersions = Array.from(
  Array.from({ length: LastEditVersion - FirstEditVersion + 1 }).keys(),
  (versionOffset) => FirstEditVersion + versionOffset,
);
const GreetPrefix = 'greet_';
const InitialDefinition = '# First docs\n# $1: first\ngreet() { print "$1" }\n';

async function openProviderProject() {
  const root = createProjectDirectory();
  const filename = path.join(root, 'definitions.zsh');
  const uri = pathToFileURL(filename).href;
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  fs.writeFileSync(filename, InitialDefinition);
  const client = createLspClient();
  onTestFinished(client.close);
  await client.initialize({
    projectRoot: root,
    capabilities: { diagnosticRefresh: true, watchRegistration: true },
  });
  await client.documents.open(uri, InitialDefinition);
  await client.documents.open(caller, 'greet one\n');
  await client.documents.completions(caller, 'greet'.length);

  return { client, root, filename, uri, caller };
}

function matchingRecords(records: readonly string[], text: string): readonly string[] {
  return records.filter((record) => record.includes(text));
}

function recentMatches(
  parsed: () => readonly string[],
  { start, text }: { start: number; text: string },
) {
  return () => matchingRecords(parsed().slice(start), text);
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('編集の解析をまとめる場合', () => {
    test('連続編集を最新内容の一回の解析へまとめ、補完要求では待機せず反映する', async () => {
      const { client, parsed, root, uri } = await openObservedProject({
        content: 'greet_old() { : }\n',
        capabilities: { diagnosticRefresh: true, watchRegistration: true },
      });
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      await client.documents.open(caller, GreetPrefix);
      await client.documents.completions(caller, GreetPrefix.length);
      const before = parsed();

      for (const version of BurstVersions) {
        await client.documents.edit(uri, {
          content: `# Version ${version}\ngreet_final() { : }\n`,
          version,
        });
      }

      expect(await client.documents.completions(caller, GreetPrefix.length)).toMatchObject([
        { label: 'greet_final' },
      ]);
      const additions = parsed().slice(before.length);

      expect(matchingRecords(additions, 'greet_final')).toHaveLength(1);
      expect(additions).toEqual([expect.stringContaining(`Version ${LastEditVersion}`)]);
    });

    test('要求がなくても待機後に最新bufferを解析する', async () => {
      const { client, parsed, uri } = await openObservedProject({
        content: 'old() { : }\n',
        capabilities: { diagnosticRefresh: false },
      });
      const before = parsed();

      for (const version of BurstVersions) {
        await client.documents.edit(uri, {
          content: `# Version ${version}\nquiet_latest() { : }\n`,
          version,
        });
      }

      const latest = `Version ${LastEditVersion}`;

      await expect
        .poll(recentMatches(parsed, { start: before.length, text: latest }))
        .toEqual([expect.stringContaining('quiet_latest')]);
      expect(parsed().at(-1)).toContain(latest);
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('保留中の編集を補完・定義・hoverの要求で反映する場合', () => {
    test('以前の補完項目を解決しても最新の文書情報を返す', async () => {
      const { client, uri, caller } = await openProviderProject();
      const prefix = 'gre';
      await client.documents.edit(caller, { content: prefix });
      const completion = CompletionFixture.atLabel(
        await client.documents.completions(caller, prefix.length),
        'greet',
      );

      if (!completion) {
        throw new Error('greet completion required');
      }

      await client.documents.edit(uri, { content: InitialDefinition.replace('First', 'Later') });

      expect(
        await LspTimeout.request(
          client.connection.sendRequest(CompletionResolveRequest.type, completion),
        ),
      ).toMatchObject({ documentation: { value: expect.stringContaining('Later docs') } });
    });

    test('定義の位置を最新のbufferに合わせる', async () => {
      const { client, uri, caller } = await openProviderProject();
      await client.documents.edit(uri, { content: `\n${InitialDefinition}` });
      const params = { textDocument: { uri: caller }, position: { line: 0, character: 2 } };

      expect(
        await LspTimeout.request(client.connection.sendRequest(DefinitionRequest.type, params)),
      ).toMatchObject({ uri, range: { start: { line: 3 } } });
    });

    test('hoverに最新のドキュメントを反映する', async () => {
      const { client, uri, caller } = await openProviderProject();
      await client.documents.edit(uri, { content: InitialDefinition.replace('First', 'Fresh') });
      const params = { textDocument: { uri: caller }, position: { line: 0, character: 2 } };

      expect(
        await LspTimeout.request(client.connection.sendRequest(HoverRequest.type, params)),
      ).toMatchObject({ contents: { value: expect.stringContaining('Fresh docs') } });
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('保留中の編集を診断・署名要求で反映する場合', () => {
    test('文書診断では最新の引数契約を使う', async () => {
      const { client, uri, caller } = await openProviderProject();
      await client.documents.edit(uri, {
        content: InitialDefinition.replace('$1: first', '$2: second'),
      });

      expect(
        await LspTimeout.request(
          client.connection.sendRequest(DocumentDiagnosticRequest.type, {
            textDocument: { uri: caller },
          }),
        ),
      ).toMatchObject({
        items: [
          { code: 'missing-positional-argument', message: 'Missing required argument(s): $2' },
        ],
      });
    });

    test('署名では最新の引数説明を使う', async () => {
      const { client, uri, caller } = await openProviderProject();
      await client.documents.edit(uri, {
        content: InitialDefinition.replace('$1: first', '$1: newest'),
      });
      const call = 'greet ';
      await client.documents.edit(caller, { content: call });

      expect(
        await LspTimeout.request(
          client.connection.sendRequest(SignatureHelpRequest.type, {
            textDocument: { uri: caller },
            position: { line: 0, character: call.length },
          }),
        ),
      ).toMatchObject({ signatures: [{ parameters: [{ documentation: { value: 'newest' } }] }] });
    });

    test('workspace診断では最新の版と診断を一致させる', async () => {
      const { client, uri } = await openProviderProject();
      const editedVersion = 7;
      await client.documents.edit(uri, {
        content: `\n${InitialDefinition}fixture_debounce_never_defined\n`,
        version: editedVersion,
      });
      const workspace = await LspTimeout.request(
        client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
          previousResultIds: [],
        }),
      );

      expect(DiagnosticFixture.reportAt(workspace.items, uri)).toMatchObject({
        version: editedVersion,
        items: [{ code: 'empty-line' }, { code: 'undefined-command' }],
      });
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('保存・終了で保留中の通知を反映する場合', () => {
    test('save/closeはdisk通知とbuffer更新を併せて反映する', async () => {
      const { client, root, filename, uri, caller } = await openProviderProject();
      const watched = path.join(root, 'watched.zsh');
      fs.writeFileSync(watched, 'watch_merged() { : }\n');
      await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [{ uri: pathToFileURL(watched).href, type: FileChangeType.Created }],
      });
      await client.documents.edit(uri, { content: 'greet_live() { : }\n' });
      await client.documents.save(uri);
      const watchPrefix = 'watch_';
      await client.documents.edit(caller, { content: watchPrefix });

      expect(await client.documents.completions(caller, watchPrefix.length)).toMatchObject([
        { label: 'watch_merged' },
      ]);
      await client.documents.edit(uri, { content: 'greet_pending() { : }\n' });
      fs.writeFileSync(filename, 'greet_disk() { : }\n');
      await client.documents.close(uri);
      await client.documents.edit(caller, { content: GreetPrefix });

      expect(await client.documents.completions(caller, GreetPrefix.length)).toMatchObject([
        { label: 'greet_disk' },
      ]);
    });

    test('shutdown時に保留中の解析を破棄し、タイマーを残さず終了する', async () => {
      const { client, parsed, uri } = await openObservedProject({
        content: 'old() { : }\n',
        capabilities: { diagnosticRefresh: false },
      });
      const before = parsed();
      await client.documents.edit(uri, { content: 'discarded_on_shutdown() { : }\n' });
      await client.close();

      expect(parsed()).toEqual(before);
    });
  });
});
