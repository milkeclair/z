import { describe, expect, test } from 'vitest';
import { projectFileFunctions } from '../../src/refreshFunctions/projectFileFunctions';
import { createZshFileHydration } from '../../src/zshHydrator';

describe('projectFileFunctions', () => {
  describe('静的な関数名を索引にする場合', () => {
    test('静的な複数名が同じ定義と表示情報を共有し、動的名を取り除く', () => {
      const hydration = createZshFileHydration({
        sourceFile: 'sample.zsh',
        file: 'sample.zsh',
        content: '# $2: second\n# $1: first\nfunction -T first $dynamic second () { : }\n',
      });
      const targets = projectFileFunctions(hydration);

      expect([...targets.keys()]).toEqual(['first', 'second']);
      expect(targets.get('first')?.[0].definition).toBe(hydration.indexes.definitions[0]);
      expect(targets.get('first')?.[0].info).toBe(targets.get('second')?.[0].info);
      expect(targets.get('second')?.[0].info.args).toMatchObject([
        { kind: 'positional', position: 1, description: 'first' },
        { kind: 'positional', position: 2, description: 'second' },
      ]);
    });

    test('同名の定義を出現順に保持する', () => {
      const hydration = createZshFileHydration({
        sourceFile: 'sample.zsh',
        file: 'sample.zsh',
        content: 'first() { : }\nsecond() { : }\nfirst() { echo yes }\n',
      });
      const targets = projectFileFunctions(hydration);

      expect([...targets.keys()]).toEqual(['first', 'second']);
      expect(targets.get('first')?.map(({ definition }) => definition)).toEqual([
        hydration.indexes.definitions[0],
        hydration.indexes.definitions[2],
      ]);
    });

    test('動的名だけの定義からは候補を生成しない', () => {
      const hydration = createZshFileHydration({
        sourceFile: 'sample.zsh',
        file: 'sample.zsh',
        content: 'function $dynamic () { : }\n',
      });

      expect(hydration.indexes.definitions).toHaveLength(1);
      expect(projectFileFunctions(hydration).size).toBe(0);
    });
  });
});
