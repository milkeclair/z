import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { zInitialize } from '../../src/server/initialize';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  temporaryDirectories.cleanup();
});

function initialize(params: Parameters<typeof zInitialize>[0]) {
  return zInitialize({
    initializationOptions: { zPath: '' },
    ...params,
  });
}

describe('zInitialize', () => {
  describe('追加ライブラリの索引を選ぶ場合', () => {
    test('workspaceと外部zPathの索引を初期化してworkspaceを優先する', () => {
      const root = temporaryDirectories.create('z-initialize-');
      const legacy = temporaryDirectories.create('z-initialize-');
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'greet() { : }\n');
      fs.writeFileSync(path.join(legacy, 'legacy.zsh'), 'z.legacy() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: legacy },
      });

      expect([...result.snapshot.targets.keys()]).toEqual(['greet', 'z.legacy']);
      expect(result.snapshot.libraryHydrator.projectRoot).toBe(legacy);
      expect(result.snapshot.hydrator.projectRoot).toBe(root);
      expect(result.serverCapabilities.capabilities.textDocumentSync).toMatchObject({ save: true });
    });

    test('workspaceと同じzPathは追加の索引を作らない', () => {
      const root = temporaryDirectories.create('z-initialize-');
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'greet() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: root },
      });

      expect(result.snapshot.libraryHydrator.projectRoot).toBe('');
      expect(result.snapshot.targets.get('greet')).toHaveLength(1);
    });

    test('workspace配下のzPathも既存の索引を利用する', () => {
      const root = temporaryDirectories.create('z-initialize-');
      const library = path.join(root, 'library');
      fs.mkdirSync(library);
      fs.writeFileSync(path.join(library, 'sample.zsh'), 'greet() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: library },
      });

      expect(result.snapshot.libraryHydrator.projectRoot).toBe('');
      expect(result.snapshot.targets.get('greet')).toHaveLength(1);
    });
  });
});

describe('zInitialize', () => {
  describe('プロジェクトルートを選ぶ場合', () => {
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

    test('workspaceがあれば旧ルート指定より優先する', () => {
      const root = temporaryDirectories.create('z-initialize-');
      const legacy = temporaryDirectories.create('z-initialize-');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        rootUri: pathToFileURL(legacy).href,
        rootPath: legacy,
      });

      expect(result.workspaceRoot).toBe(root);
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
