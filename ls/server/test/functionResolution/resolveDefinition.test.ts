import { describe, expect, test } from 'vitest';
import { createDefinitionResolver } from '../../src/functionResolution/resolveDefinition';
import { projectFileFunctions } from '../../src/refreshFunctions/projectFileFunctions';
import { createZshFileHydration } from '../../src/zshHydrator';

describe('createDefinitionResolver', () => {
  describe('ローカルな関数の定義を解決する場合', () => {
    test('複数名と同名の再定義を位置に応じて解決する', () => {
      const file = createZshFileHydration({
        sourceFile: 'local.zsh',
        file: 'local.zsh',
        content: 'function alpha beta () { : }\nalpha\nalpha() { : }\nalpha\n',
      });
      const resolve = createDefinitionResolver({
        project: { files: new Map(), targets: new Map() },
        file,
        scopes: [],
      });

      expect(resolve('alpha', 0)).toBe(file.indexes.definitions[0]);
      expect(resolve('beta', 0)).toBe(file.indexes.definitions[0]);
      expect(resolve('alpha', file.indexes.definitions[1].range.start.offset)).toBe(
        file.indexes.definitions[1],
      );
      expect(resolve('missing', 0)).toBeUndefined();
    });
  });

  describe('プロジェクトの登録済みファイルと解析対象が異なる場合', () => {
    test('同じパスであっても解析対象のローカルな定義を優先する', () => {
      const sourceFile = 'example.zsh';
      const registered = createZshFileHydration({
        sourceFile,
        file: sourceFile,
        content: 'alpha() { : }\nbeta() { : }',
      });
      const document = createZshFileHydration({
        sourceFile,
        file: sourceFile,
        content: 'alpha() { print changed }',
      });
      const resolve = createDefinitionResolver({
        project: {
          files: new Map([[registered.file, registered]]),
          targets: projectFileFunctions(registered),
        },
        file: document,
        scopes: [],
      });

      expect(resolve('alpha', 0)).toBe(document.indexes.definitions[0]);
      expect(resolve('beta', 0)).toBe(registered.indexes.definitions[1]);
    });
  });

  describe('外側の埋め込みコードとプロジェクトを参照する場合', () => {
    test('外側の最も近いスコープをプロジェクトより先に解決する', () => {
      const file = createZshFileHydration({
        sourceFile: 'inner.zsh',
        file: 'inner.zsh',
        content: 'alpha',
      });
      const parent = createZshFileHydration({
        sourceFile: 'parent.zsh',
        file: 'parent.zsh',
        content: 'alpha() { : }',
      });
      const project = createZshFileHydration({
        sourceFile: 'project.zsh',
        file: 'project.zsh',
        content: 'alpha() { : }\nbeta() { : }',
      });
      const resolve = createDefinitionResolver({
        project: {
          files: new Map([[project.file, project]]),
          targets: projectFileFunctions(project),
        },
        file,
        scopes: [{ file: parent, offset: 0 }],
      });

      expect(resolve('alpha', 0)).toBe(parent.indexes.definitions[0]);
      expect(resolve('beta', 0)).toBe(project.indexes.definitions[1]);
    });
  });
});
