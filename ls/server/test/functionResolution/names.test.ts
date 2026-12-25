import { describe, expect, test } from 'vitest';
import { candidateNames } from '../../src/functionResolution/names';
import { projectFileFunctions } from '../../src/refreshFunctions/projectFileFunctions';
import { createZshFileHydration } from '../../src/zshHydrator';

describe('candidateNames', () => {
  describe('埋め込みスコープの候補を求める場合', () => {
    test('公開索引を変更せず内側と外側の名前を集める', () => {
      const sourceFile = 'example.zsh';
      const globalFile = createZshFileHydration({
        sourceFile,
        file: sourceFile,
        content: 'global_helper() { : }\n',
      });
      const localFile = createZshFileHydration({
        sourceFile,
        file: sourceFile,
        content: 'local_helper() { : }\n',
      });
      const globalTargets = projectFileFunctions(globalFile);
      const localTargets = projectFileFunctions(localFile);

      const target = globalTargets.get('global_helper')?.[0];

      if (!target) {
        throw new Error('global function required');
      }

      const names = candidateNames(globalTargets, {
        scope: { targets: localTargets, offsetInParent: target.nameNode.range.start.offset },
      });

      expect(names).toEqual(new Set(['global_helper', 'local_helper']));
      expect([...globalTargets.keys()]).toEqual(['global_helper']);
    });

    test('文書固有の名前とプロジェクトの名前を混同せず候補へ加える', () => {
      const globalFile = createZshFileHydration({
        sourceFile: 'project.zsh',
        file: 'project.zsh',
        content: 'project_only() { : }',
      });
      const document = createZshFileHydration({
        sourceFile: 'local.zsh',
        file: 'local.zsh',
        content: 'document_only() { : }',
      });
      const projectTargets = projectFileFunctions(globalFile);
      const documentTargets = projectFileFunctions(document);

      const names = candidateNames(projectTargets, { documentTargets });

      expect(names).toEqual(new Set(['project_only', 'document_only']));
      expect([...projectTargets.keys()]).toEqual(['project_only']);
      expect([...documentTargets.keys()]).toEqual(['document_only']);
    });
  });
});
