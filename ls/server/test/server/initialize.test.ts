import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import type { InitializeParams } from 'vscode-languageserver/node';
import { zInitialize } from '../../src/server/initialize';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  temporaryDirectories.cleanup();
});

function initialize(params: Partial<InitializeParams>) {
  return zInitialize({ processId: null, rootUri: null, capabilities: {}, ...params });
}

describe('zInitialize', () => {
  describe('プロジェクトを初期化する場合', () => {
    test('workspaceフォルダをzPathより優先して一般名の関数を取得する', () => {
      const root = temporaryDirectories.create('z-initialize-');
      const legacy = temporaryDirectories.create('z-initialize-');
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'greet() { : }\n');
      fs.writeFileSync(path.join(legacy, 'legacy.zsh'), 'z.legacy() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: legacy },
      });

      expect([...result.snapshot.targets.keys()]).toEqual(['greet']);
      expect(result.snapshot.hydrator.projectRoot).toBe(root);
      expect(result.serverCapabilities.capabilities.textDocumentSync).toMatchObject({ save: true });
    });

    test('非ローカルのworkspaceを飛ばし、最初のローカルフォルダを採用する', () => {
      const root = temporaryDirectories.create('z-initialize-');
      const result = initialize({
        workspaceFolders: [
          { uri: 'untitled:root', name: 'remote' },
          { uri: pathToFileURL(root).href, name: 'local' },
        ],
      });

      expect(result.workspaceRoot).toBe(root);
      expect(result.snapshot.hydrator.projectRoot).toBe(root);
    });

    test('rootUriをローカルルートとして扱う', () => {
      const root = temporaryDirectories.create('z-initialize-');

      expect(initialize({ rootUri: pathToFileURL(root).href }).snapshot.hydrator.projectRoot).toBe(
        root,
      );
    });

    test('旧rootPathをローカルルートとして扱う', () => {
      const root = temporaryDirectories.create('z-initialize-');

      expect(initialize({ rootPath: root }).snapshot.hydrator.projectRoot).toBe(root);
    });

    test('rootUriがローカルでなければ旧rootPathを使う', () => {
      const root = temporaryDirectories.create('z-initialize-');

      expect(
        initialize({ rootUri: 'untitled:root', rootPath: root }).snapshot.hydrator.projectRoot,
      ).toBe(root);
    });

    test('workspaceのない既存クライアントは設定したzPathへフォールバックする', () => {
      const root = temporaryDirectories.create('z-initialize-');
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'z.legacy() { : }\n');
      const result = initialize({ initializationOptions: { zPath: root } });

      expect(result.workspaceRoot).toBe('');
      expect(result.snapshot.hydrator.projectRoot).toBe(root);
      expect([...result.snapshot.targets.keys()][0]).toBe('z.legacy');
    });
  });
});
