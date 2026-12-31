import { describe, expect, test } from 'vitest';
import { functionMarkdown } from '../../src/connection/functionDoc';
import { parameterFixture } from '../support/parameterFixture';

describe('functionMarkdown', () => {
  describe('型アノテーションがない場合', () => {
    test('型アノテーションを付与しない', () => {
      const argument = parameterFixture({
        name: 'behavior',
        kind: 'named',
        optional: true,
        code: null,
      });

      const markdown = functionMarkdown('helper', {
        documentation: { description: '', reply: '', return: '', example: '' },
        args: [argument],
      });

      expect(markdown).toContain('- `$behavior?:` ');
      expect(markdown).not.toContain('[code');
    });
  });
});

describe('functionMarkdown', () => {
  describe('code型を表示する場合', () => {
    test('型名を角括弧で囲む', () => {
      const argument = parameterFixture({
        name: 'behavior',
        kind: 'named',
        optional: true,
        code: [],
      });

      const markdown = functionMarkdown('helper', {
        documentation: { description: '', reply: '', return: '', example: '' },
        args: [argument],
      });

      expect(markdown).toContain('- `$behavior? [code]:` ');
    });

    test('許可値の引用符とバックスラッシュをエスケープする', () => {
      const argument = parameterFixture({
        name: 'behavior',
        kind: 'named',
        optional: true,
        code: ['call_original', "a'b", 'a\\b'],
      });

      const markdown = functionMarkdown('helper', {
        documentation: { description: '', reply: '', return: '', example: '' },
        args: [argument],
      });

      expect(markdown).toContain("[code | 'call_original' | 'a\\'b' | 'a\\\\b']");
    });
  });
});

describe('functionMarkdown', () => {
  describe('複数の引数を表示する場合', () => {
    test('引数の名前と説明を別々の索引から照合せず、その引数の情報を表示する', () => {
      const comment = { description: '', reply: '', return: '', example: '' };
      const first = parameterFixture({
        kind: 'positional',
        position: 1,
        description: 'first',
        code: null,
      });
      const second = parameterFixture({
        kind: 'named',
        name: 'option',
        optional: true,
        description: 'second',
        code: ['skip'],
      });

      const markdown = functionMarkdown('helper', {
        documentation: comment,
        args: [first, second],
      });

      expect(markdown).toContain('- `$1:` first');
      expect(markdown).toContain("- `$option? [code | 'skip']:` second");
    });
  });
});
