import { describe, expect, test } from 'vitest';
import { type ArgumentUsage, observeArgumentUsage } from '../../src/diagnostics/argumentUsage';
import { stackValues } from '../../src/util/stack';
import { createZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

function argumentWord(raw: string) {
  const file = createZshFileHydration({
    file: 'fixture.zsh',
    sourceFile: 'fixture.zsh',
    content: `print ${raw}`,
  });
  const word = findAll(file.analysis.ast, 'word').find((node) => node.raw === raw);

  if (!word) {
    throw new Error('argument word expected');
  }

  return word;
}

describe('observeArgumentUsage', () => {
  describe('静的な引数の使用を追跡する場合', () => {
    test('位置引数の先頭の0を数値として正規化する', () => {
      const initial: ArgumentUsage = { kind: 'tracked', reads: null };
      const usage = observeArgumentUsage(initial, argumentWord('"$01"'));

      expect(usage).toMatchObject({
        kind: 'tracked',
        reads: { value: { kind: 'positional', position: 1 } },
      });
      expect(initial.reads).toBeNull();
    });

    test('名前付き添字を読み取る場合は変数名と添字の使用を両方記録する', () => {
      const usage = observeArgumentUsage(
        { kind: 'tracked', reads: null },
        argumentWord('"$args[key]"'),
      );

      expect(usage.kind).toBe('tracked');

      if (usage.kind !== 'tracked') {
        throw new Error('tracked usage expected');
      }

      expect(Array.from(stackValues(usage.reads))).toEqual([
        { kind: 'named', name: 'key' },
        { kind: 'named', name: 'args' },
      ]);
    });

    test('全引数を読み取った時点で以後の個別追跡を行わない', () => {
      const usage = observeArgumentUsage({ kind: 'tracked', reads: null }, argumentWord('"$@"'));

      expect(usage).toEqual({ kind: 'all' });
      expect(observeArgumentUsage(usage, argumentWord('"$1"'))).toBe(usage);
    });

    test('解決できない展開が現れた時点で以後の個別追跡を行わない', () => {
      const expression = '"$' + '{value:-fallback}"';
      const usage = observeArgumentUsage(
        { kind: 'tracked', reads: null },
        argumentWord(expression),
      );

      expect(usage).toEqual({ kind: 'uncertain' });
      expect(observeArgumentUsage(usage, argumentWord('"$1"'))).toBe(usage);
    });
  });
});
