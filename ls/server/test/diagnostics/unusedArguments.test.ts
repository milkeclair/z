import { describe, expect, test } from 'vitest';
import type { ArgumentUsage } from '../../src/diagnostics/argumentUsage';
import { unusedArguments } from '../../src/diagnostics/unusedArguments';
import { pushStack } from '../../src/util/stack';
import { createZshFileHydration } from '../../src/zshHydrator';

function documentedFunction() {
  const content = '# $1: first\n# $option: named\n# $@: rest\nowner() { : }\n';
  const file = createZshFileHydration({ file: 'fixture.zsh', sourceFile: 'fixture.zsh', content });

  return file.definitions[0];
}

describe('unusedArguments', () => {
  describe('確定した引数使用と文書化された引数を比較する場合', () => {
    test('重複した読み取りを一度の使用とみなし、未使用を文書順に報告する', () => {
      const usage: ArgumentUsage = {
        kind: 'tracked',
        reads: pushStack(
          { kind: 'positional', position: 1 },
          pushStack({ kind: 'positional', position: 1 }),
        ),
      };

      const diagnostics = unusedArguments(documentedFunction(), usage);

      expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
        "Argument 'option' is never used.",
        "Argument '$@' is never used.",
      ]);
    });

    test('全引数の使用が確定していれば未使用診断を生成しない', () => {
      expect(unusedArguments(documentedFunction(), { kind: 'all' })).toEqual([]);
    });

    test('使用が不確定であれば未使用診断を生成しない', () => {
      expect(unusedArguments(documentedFunction(), { kind: 'uncertain' })).toEqual([]);
    });
  });
});
