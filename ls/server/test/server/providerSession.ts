import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, onTestFinished } from 'vitest';
import {
  type CompletionItem,
  CompletionRequest,
  CompletionResolveRequest,
  DefinitionRequest,
  HoverRequest,
} from 'vscode-languageserver/node';
import { greeting } from '../support/greeting';
import { markedDocument } from '../support/markedDocument';
import { createTemporaryDirectories } from '../support/tempDirectories';
import { createLspClient } from './client';
import { LspTimeout } from './timeouts';

/** 定義を共有するケースは同じ接続を使い、呼び出し文書は各ケースで開閉する。 */
export function providerSession(definition = greeting) {
  const directories = createTemporaryDirectories();
  const project: { client?: ReturnType<typeof createLspClient>; root?: string } = {};
  beforeAll(async () => {
    const root = directories.create('z-provider-');
    fs.writeFileSync(path.join(root, '日本語 name.zsh'), definition);
    const client = createLspClient({
      env: { ...process.env, ZDOTDIR: directories.create('z-shell-') },
    });
    project.root = root;
    project.client = client;
    await client.initialize({ projectRoot: root, capabilities: {} });
  }, LspTimeout.test);
  afterAll(async () => {
    try {
      await project.client?.close();
    } finally {
      directories.cleanup();
    }
  });

  return async function open(source: string) {
    const { client, root } = project;

    if (!client || !root) {
      throw new Error('未初期化の接続です');
    }

    const uri = pathToFileURL(path.join(root, 'caller.zsh')).href;
    const { document, offset } = markedDocument(source, uri);
    const params = { textDocument: { uri }, position: document.positionAt(offset) };
    await client.documents.open(uri, document.getText());
    onTestFinished(() => client.documents.close(uri));
    const { connection } = client;

    return {
      document,
      definitionUri: pathToFileURL(path.join(root, '日本語 name.zsh')).href,
      hover: () => LspTimeout.request(connection.sendRequest(HoverRequest.type, params)),
      definition: () => LspTimeout.request(connection.sendRequest(DefinitionRequest.type, params)),
      completion: {
        items: () => LspTimeout.request(connection.sendRequest(CompletionRequest.type, params)),
        resolve: (item: CompletionItem) =>
          LspTimeout.request(connection.sendRequest(CompletionResolveRequest.type, item)),
      },
    };
  };
}
