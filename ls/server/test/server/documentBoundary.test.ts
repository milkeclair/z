import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { describe, expect, onTestFinished, test } from 'vitest';
import {
  CompletionResolveRequest,
  DidChangeConfigurationNotification,
  HoverRequest,
} from 'vscode-languageserver/node';
import { createLspClient } from './client';
import { createProjectDirectory } from './projectDirectory';
import { LspTimeout } from './timeouts';

async function openBoundaryProject() {
  const root = createProjectDirectory();
  const uri = pathToFileURL(path.join(root, 'new.zsh')).href;
  const outside = pathToFileURL(path.join(path.dirname(root), 'outside.zsh')).href;
  const client = createLspClient();
  const prefix = 'gre';

  onTestFinished(client.close);
  await client.initialize({ projectRoot: root, capabilities: { diagnosticRefresh: false } });
  await client.documents.open(uri, '# New docs\ngreet() { : }\n');
  await client.documents.open(outside, 'z.outside() { : }\n');
  await client.documents.edit(uri, { content: `${prefix}\n# New docs\ngreet() { : }\n` });

  return { root, uri, client, prefix };
}

describe('startServer', { timeout: LspTimeout.test }, () => {
  describe('新規文書とworkspace外の文書を開く場合', () => {
    test('一般名を補完し、workspace境界と任意capabilityを維持する', async () => {
      const { root, uri, client, prefix } = await openBoundaryProject();
      const items = await client.documents.completions(uri, prefix.length);

      expect(items).toMatchObject([{ label: 'greet' }]);
      expect(items[0].textEdit).toMatchObject({
        range: {
          start: { line: 0, character: 0 },
          end: { line: 0, character: prefix.length },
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
      await client.documents.edit(uri, { content: 'greet\n# New docs\ngreet() { : }\n' });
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

      expect(await client.documents.completions(uri, prefix.length)).toMatchObject([
        { label: 'greet' },
      ]);
      const refreshObservationMs = 650;

      await setTimeout(refreshObservationMs);

      expect(client.trace.registrations()).toEqual([]);
      expect(client.trace.refreshRequests).toEqual([]);
    });
  });
});
