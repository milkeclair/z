import { describe, expect, test } from 'vitest';
import { createDefinitionResolver } from '../../src/functionResolution/resolveDefinition';
import { projectFileFunctions } from '../../src/refreshFunctions/projection';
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
        files: new Map(),
        targets: new Map(),
        file,
        scopes: [],
      });

      expect(resolve('alpha', 0)).toBe(file.definitions[0]);
      expect(resolve('beta', 0)).toBe(file.definitions[0]);
      expect(resolve('alpha', file.definitions[1].range.start.offset)).toBe(file.definitions[1]);
      expect(resolve('missing', 0)).toBeUndefined();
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
        files: new Map([[project.file, project]]),
        targets: projectFileFunctions(project),
        file,
        scopes: [{ file: parent, offset: 0 }],
      });

      expect(resolve('alpha', 0)).toBe(parent.definitions[0]);
      expect(resolve('beta', 0)).toBe(project.definitions[1]);
    });
  });
});
