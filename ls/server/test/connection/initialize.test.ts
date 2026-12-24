import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { zInitialize } from '../../src/connection/initialize';
import type { InitializeParams } from '../../src/vscode_type';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

function createLanguageFeatureRequest(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z-initialize-'));
  temporaryDirectories.track(root);

  return root;
}

afterEach(() => {
  temporaryDirectories.cleanup();
});

function initialize(params: Partial<InitializeParams>) {
  return zInitialize({ processId: null, rootUri: null, capabilities: {}, ...params });
}

describe('zInitialize', () => {
  describe('プロジェクトを初期化する場合', () => {
    test('workspaceフォルダの一般名とzPathの関数を取得する', () => {
      const root = createLanguageFeatureRequest();
      const legacy = createLanguageFeatureRequest();
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'greet() { : }\n');
      fs.writeFileSync(path.join(legacy, 'legacy.zsh'), 'z.legacy() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: legacy },
      });

      expect(result.projectRoot).toBe(root);
      expect(result.libraryRoot).toBe(legacy);
      expect(result.functions.map((fn) => fn.name)).toEqual(['greet', 'z.legacy']);
      expect(result.snapshot.hydrator.projectRoot).toBe(root);
      expect(result.serverCapabilities.capabilities.textDocumentSync).toMatchObject({ save: true });
    });

    test('zPathがworkspaceと同じ場合に関数を二重に登録しない', () => {
      const root = createLanguageFeatureRequest();
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'z.local() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: root },
      });

      expect(result.libraryRoot).toBe('');
      expect(result.functions.map((fn) => fn.name)).toEqual(['z.local']);
    });

    test('workspace配下のzPathを重複走査しない', () => {
      const root = createLanguageFeatureRequest();
      const library = path.join(root, '.z');
      fs.mkdirSync(library);
      fs.writeFileSync(path.join(library, 'sample.zsh'), 'z.local() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: library },
      });

      expect(result.libraryRoot).toBe('');
      expect(result.functions.map((fn) => fn.name)).toEqual(['z.local']);
    });

    test('zPathが存在しない場合もworkspaceの関数を取得する', () => {
      const root = createLanguageFeatureRequest();
      const library = createLanguageFeatureRequest();
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'greet() { : }\n');
      const result = initialize({
        workspaceFolders: [{ uri: pathToFileURL(root).href, name: 'workspace' }],
        initializationOptions: { zPath: path.join(library, 'missing') },
      });

      expect(result.functions.map((fn) => fn.name)).toEqual(['greet']);
    });

    test('rootUriと旧rootPathをローカルルートとして扱う', () => {
      const root = createLanguageFeatureRequest();

      expect(initialize({ rootUri: pathToFileURL(root).href }).projectRoot).toBe(root);
      expect(initialize({ rootPath: root }).projectRoot).toBe(root);
      expect(initialize({ rootUri: 'untitled:root', rootPath: root }).projectRoot).toBe(root);
    });

    test('workspaceのない既存クライアントは設定したzPathへフォールバックする', () => {
      const root = createLanguageFeatureRequest();
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'z.legacy() { : }\n');
      const result = initialize({ initializationOptions: { zPath: root } });

      expect(result.workspaceRoot).toBe('');
      expect(result.libraryRoot).toBe('');
      expect(result.projectRoot).toBe(root);
      expect(result.functions[0].name).toBe('z.legacy');
    });
  });
});
