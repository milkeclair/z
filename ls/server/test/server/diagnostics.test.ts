import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  HoverRequest,
  SignatureHelpRequest,
  WorkspaceDiagnosticRequest,
} from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { DiagnosticFixture } from './diagnosticFixture';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

/** シェルの外部コマンド・alias・autoloadと引数契約を併せて持つ診断用プロジェクト。 */
async function openDiagnosticProject() {
  const root = createProjectDirectory();
  const definition = path.join(root, 'definition.zsh');
  const definitionUri = pathToFileURL(definition).href;
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
  fs.mkdirSync(path.join(root, 'bin'));
  fs.writeFileSync(path.join(root, 'bin', 'fixture-protocol-command'), '#!/bin/sh\nexit 0\n', {
    mode: 0o755,
  });
  fs.writeFileSync(
    path.join(root, '.zshrc'),
    [
      `path=(${JSON.stringify(path.join(root, 'bin'))} $path)`,
      "alias fixture-protocol-alias='print value'",
      'autoload -Uz fixture-protocol-autoload',
    ].join('\n'),
  );
  fs.writeFileSync(definition, '# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\n');
  const client = createLspClient({ env: { ...process.env, ZDOTDIR: root } });
  const request = DiagnosticFixture.request(client.connection, caller);

  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, capabilities: { diagnosticRefresh: false } });

  return { client, caller, definitionUri, request };
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('引用を含む引数を診断する場合', () => {
    test('引用した名前付き引数の診断・署名・hoverを実サーバーで返す', async () => {
      const root = createProjectDirectory();
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      fs.writeFileSync(
        path.join(root, 'definition.zsh'),
        [
          '# $1: first',
          '# $message: error message',
          'z.t.log.failure._handle() { print "$1" "$message" }',
          '',
        ].join('\n'),
      );
      const client = createLspClient();
      const source =
        'z.t.log.failure._handle "message=failed: expected [ $expect_display ] but got [ $actual_display ]" first\n';
      const request = DiagnosticFixture.request(client.connection, caller);

      try {
        await client.initialize({ projectRoot: root, capabilities: { diagnosticRefresh: false } });
        await client.documents.open(caller, source);

        expect(await request()).toMatchObject({ kind: 'full', items: [] });
        const position = { line: 0, character: source.indexOf('expected') };

        expect(
          await LspTimeout.request(
            client.connection.sendRequest(SignatureHelpRequest.type, {
              textDocument: { uri: caller },
              position,
            }),
          ),
        ).toMatchObject({ activeParameter: 1, signatures: [{ activeParameter: 1 }] });
        expect(
          await LspTimeout.request(
            client.connection.sendRequest(HoverRequest.type, {
              textDocument: { uri: caller },
              position,
            }),
          ),
        ).toMatchObject({ contents: { value: expect.stringContaining('error message') } });
        await client.documents.edit(caller, { content: 'z.t.log.failure._handle first\n' });

        expect(await request()).toMatchObject({
          kind: 'full',
          items: [
            {
              code: 'missing-named-argument',
              message: 'Missing required named argument: message',
            },
          ],
        });
      } finally {
        await client.close();
      }
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('シェル環境を解決する場合', () => {
    test('シェル環境を解決し、依存先の引数変更と診断抑制を反映する', async () => {
      const { client, caller, definitionUri, request } = await openDiagnosticProject();

      await client.documents.open(
        caller,
        'greet "hello\nworld"\nfixture-protocol-command\nfixture-protocol-alias\nfixture-protocol-autoload\n',
      );

      expect(await request()).toMatchObject({
        kind: 'full',
        items: [
          { code: 'missing-positional-argument', message: 'Missing required argument(s): $2' },
        ],
      });
      await client.documents.open(definitionUri, '# $1: first\ngreet() { print "$1" }\n');

      expect(await request()).toMatchObject({ kind: 'full', items: [] });
      await client.documents.edit(caller, {
        content: 'greet # zls: ignore\nfixture-unresolved-command\n',
      });

      expect(await request()).toMatchObject({
        items: [{ code: 'undefined-command', range: { start: { line: 1, character: 0 } } }],
      });
      await client.documents.edit(caller, { content: 'greet # zls: ignore\n' });

      expect(await request()).toMatchObject({ items: [] });
    });
  });
});

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('モジュールを読み込む場合', () => {
    test('moduleの読み込み宣言を編集すると未編集文書の診断も更新する', async () => {
      const root = createProjectDirectory();
      fs.writeFileSync(path.join(root, '.zshrc'), '');
      const declaration = path.join(root, 'module.zsh');
      const declarationUri = pathToFileURL(declaration).href;
      const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;
      fs.writeFileSync(declaration, 'zmodload zsh/zpty\n');
      const client = createLspClient({ env: { ...process.env, ZDOTDIR: root } });
      const request = DiagnosticFixture.request(client.connection, caller);

      try {
        await client.initialize({ projectRoot: root, capabilities: { diagnosticRefresh: false } });
        await client.documents.open(caller, 'zpty\n');

        expect(await request()).toMatchObject({ items: [] });
        await client.documents.open(declarationUri, 'zmodload zsh/zpty\n');
        await client.documents.edit(declarationUri, { content: '' });

        expect(await request()).toMatchObject({ items: [{ code: 'undefined-command' }] });
        await client.documents.edit(declarationUri, { content: 'zmodload zsh/zpty\n' });

        expect(await request()).toMatchObject({ items: [] });
        const workspace = await LspTimeout.request(
          client.connection.sendRequest(WorkspaceDiagnosticRequest.type, { previousResultIds: [] }),
        );

        expect(DiagnosticFixture.reportAt(workspace.items, caller)).toMatchObject({
          version: 1,
          items: [],
        });
      } finally {
        await client.close();
      }
    });
  });
});
