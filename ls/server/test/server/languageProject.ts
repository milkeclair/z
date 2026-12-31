import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { onTestFinished } from 'vitest';
import {
  DefinitionRequest,
  HoverRequest,
  type Position,
  SemanticTokensRequest,
  SignatureHelpRequest,
} from 'vscode-languageserver/node';
import { createLspClient, type WorkspaceSupport } from './client';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

type LanguageProject = {
  readonly definition: string;
  readonly file?: string;
  readonly capabilities?: WorkspaceSupport;
  readonly isolatedShell?: boolean;
};

/** 同一の呼び出し文書へ実サーバーの言語機能を要求し、初期化失敗時も接続を閉じる。 */
export async function openLanguageProject({
  definition,
  file = 'definition.zsh',
  capabilities = { diagnosticRefresh: false },
  isolatedShell = false,
}: LanguageProject) {
  const root = createProjectDirectory();
  const filename = path.join(root, file);
  fs.writeFileSync(filename, definition);
  const caller = pathToFileURL(path.join(root, 'caller.zsh')).href;

  if (isolatedShell) {
    fs.writeFileSync(path.join(root, '.zshrc'), '');
  }

  const client = createLspClient(isolatedShell ? { env: { ...process.env, ZDOTDIR: root } } : {});
  onTestFinished(client.close);
  const initialized = await client.initialize({ projectRoot: root, capabilities });
  const params = (position: Position) => ({ textDocument: { uri: caller }, position });

  return {
    client,
    root,
    filename,
    initialized,
    caller,
    definitionUri: pathToFileURL(filename).href,
    definitionAt(position: Position) {
      return LspTimeout.request(
        client.connection.sendRequest(DefinitionRequest.type, params(position)),
      );
    },
    hoverAt(position: Position) {
      return LspTimeout.request(client.connection.sendRequest(HoverRequest.type, params(position)));
    },
    semanticTokens() {
      return LspTimeout.request(
        client.connection.sendRequest(SemanticTokensRequest.type, {
          textDocument: { uri: caller },
        }),
      );
    },
    signatureAt(position: Position) {
      return LspTimeout.request(
        client.connection.sendRequest(SignatureHelpRequest.type, params(position)),
      );
    },
  };
}
