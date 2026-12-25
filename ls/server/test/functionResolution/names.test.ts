import { describe, expect, test } from 'vitest';
import { candidateNames } from '../../src/functionResolution/names';
import { projectFileFunctions } from '../../src/refreshFunctions/projection';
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
      const globalTargets = projectFileFunctions(globalFile).targets;
      const localTargets = projectFileFunctions(localFile).targets;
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
  });
});
