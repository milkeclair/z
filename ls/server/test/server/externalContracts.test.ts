import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  CompletionResolveRequest,
  DefinitionRequest,
  DidChangeWatchedFilesNotification,
  FileChangeType,
} from 'vscode-languageserver/node';
import { writeClassApi } from '../support/classApi';
import { createLspClient } from './client';
import { DiagnosticFixture } from './diagnosticFixture';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('起動時に読み込まれた関数を診断する場合', () => {
    test('.zshrcが読み込んだプロジェクト外の引数契約でselfを診断する', checkExternalContract);
    test('外部関数を補完し、同名の関数ではworkspaceを優先する', checkWorkspacePriority);
    test('zPathの定義を優先し、定義の削除後は外部関数を参照する', checkLibraryPriority);
  });
});

async function checkExternalContract() {
  const root = createProjectDirectory();
  const outside = createProjectDirectory();
  const library = path.join(outside, 'shared functions');
  fs.writeFileSync(
    library,
    '# $1 [Counter<write>]: 更新するインスタンス\nexternal_update() { $1.count.set 1; }\n',
  );
  fs.writeFileSync(path.join(outside, '.zshrc'), 'source ' + JSON.stringify(library) + '\n');
  writeClassApi(root);

  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  const source = [
    'z.cls.draw Counter',
    '  z.cls.attr count default=0',
    '  # $self [Counter<read>]: 読み取るインスタンス',
    '  z.cls.method value',
    '    external_update "$self"',
    '  z.cls.method.defined',
    'z.cls.drew',
    '',
  ].join('\n');
  const client = createLspClient({ env: { ...process.env, ZDOTDIR: outside } });
  const request = DiagnosticFixture.request(client.connection, caller);
  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, capabilities: { diagnosticRefresh: false } });
  await client.documents.open(caller, source);

  expect(await request()).toMatchObject({
    kind: 'full',
    items: [
      {
        code: 'class-argument-type',
        range: { start: { line: 4 } },
        message: 'Expected Counter<write> for self, received Counter<read>.',
      },
    ],
  });
  fs.writeFileSync(
    library,
    '# $1 [Counter<read>]: 読み取るインスタンス\nexternal_update() { $1.count.get; }\n',
  );
  await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
    changes: [{ uri: pathToFileURL(library).href, type: FileChangeType.Changed }],
  });
  await expect.poll(request).toMatchObject({ kind: 'full', items: [] });
}

async function checkWorkspacePriority() {
  const root = createProjectDirectory();
  const outside = createProjectDirectory();
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  fs.writeFileSync(
    path.join(outside, '.zshrc'),
    [
      '# $1: 外部の必須引数',
      'external_shared() { print "$1"; }',
      '# 外部関数の説明',
      'external_helper() { :; }',
      '',
    ].join('\n'),
  );
  fs.writeFileSync(path.join(root, 'local.zsh'), 'external_shared() { :; }\n');
  const client = createLspClient({ env: { ...process.env, ZDOTDIR: outside } });
  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, capabilities: {} });
  await client.documents.open(caller, 'external_shared\n');
  const request = DiagnosticFixture.request(client.connection, caller);
  expect(await request()).toMatchObject({ kind: 'full', items: [] });
  const items = await client.documents.completions(caller, 'external_'.length);
  expect(items.map((item) => item.label)).toEqual(['external_shared', 'external_helper']);
  const resolved = await LspTimeout.request(
    client.connection.sendRequest(CompletionResolveRequest.type, items[1]),
  );
  expect(resolved.documentation).toMatchObject({
    value: expect.stringContaining('外部関数の説明'),
  });
  await client.documents.edit(caller, { content: 'external_helper' });
  const definition = await LspTimeout.request(
    client.connection.sendRequest(DefinitionRequest.type, {
      textDocument: { uri: caller },
      position: { line: 0, character: 2 },
    }),
  );
  expect(definition).toMatchObject({ uri: pathToFileURL(path.join(outside, '.zshrc')).href });
}

async function checkLibraryPriority() {
  const root = createProjectDirectory();
  const library = createProjectDirectory();
  const outside = createProjectDirectory();

  const external = path.join(outside, '.zshrc');
  const filename = path.join(library, 'tools.zsh');
  const uri = pathToFileURL(path.join(root, 'caller.zsh')).href;
  fs.writeFileSync(external, 'external_shared() { :; }\n');
  fs.writeFileSync(filename, 'external_shared() { :; }\n');
  const client = createLspClient({ env: { ...process.env, ZDOTDIR: outside } });
  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, zPath: library, capabilities: {} });
  await client.documents.open(uri, 'external_shared');
  const lookup = () =>
    LspTimeout.request(
      client.connection.sendRequest(DefinitionRequest.type, {
        textDocument: { uri },
        position: { line: 0, character: 1 },
      }),
    );
  expect(await lookup()).toMatchObject({ uri: pathToFileURL(filename).href });
  await client.documents.open(pathToFileURL(filename).href, 'other() { :; }\n');
  expect(await lookup()).toMatchObject({ uri: pathToFileURL(external).href });
  fs.writeFileSync(external, 'other() { :; }\n');
  await client.connection.sendNotification(DidChangeWatchedFilesNotification.type, {
    changes: [{ uri: pathToFileURL(external).href, type: FileChangeType.Changed }],
  });
  await expect.poll(() => client.documents.completions(uri, 'external_'.length)).toEqual([]);
}
