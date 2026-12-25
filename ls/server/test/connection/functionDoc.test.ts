import { describe, expect, test } from 'vitest';
import {
  argumentDisplay,
  argumentMarkdown,
  functionMarkdown,
} from '../../src/connection/functionDoc';
import type { FunctionParameter } from '../../src/zshHydrator';

describe('argumentDisplay', () => {
  describe('名前付き引数を表示する場合', () => {
    test('型アノテーションがなければ引数名と等号を返す', () => {
      const argument: FunctionParameter = {
        name: 'behavior',
        kind: 'named',
        optional: true,
        description: '',
        code: null,
      };

      const display = argumentDisplay(argument);

      expect(display).toBe('behavior=');
    });

    test('引数名の後へcode型を付ける', () => {
      const argument: FunctionParameter = {
        name: 'behavior',
        kind: 'named',
        optional: true,
        description: '',
        code: [],
      };

      const display = argumentDisplay(argument);

      expect(display).toBe('behavior= [code]');
    });
  });

  describe('位置引数を表示する場合', () => {
    test('位置番号の後へcode型を付ける', () => {
      const argument: FunctionParameter = {
        kind: 'positional',
        position: 1,
        optional: false,
        description: 'command',
        code: [],
      };

      const display = argumentDisplay(argument);

      expect(display).toBe('$1 [code]');
    });
  });
});

describe('argumentMarkdown', () => {
  describe('残りの引数を表示する場合', () => {
    test('残りの引数自身の説明とコード型を表示する', () => {
      const argument: FunctionParameter = {
        kind: 'rest',
        name: '@',
        optional: true,
        description: '続きのコマンド',
        code: [],
      };

      expect(argumentMarkdown('helper', argument)).toBe('`helper $@ [code]`\n\n続きのコマンド');
    });
  });
});

describe('functionMarkdown', () => {
  describe('型アノテーションがない場合', () => {
    test('型アノテーションを付与しない', () => {
      const argument: FunctionParameter = {
        name: 'behavior',
        kind: 'named',
        optional: true,
        description: '',
        code: null,
      };

      const markdown = functionMarkdown('helper', {
        documentation: { description: '', reply: '', return: '', example: '' },
        args: [argument],
      });

      expect(markdown).toContain('- `$behavior?:` ');
      expect(markdown).not.toContain('[code');
    });
  });

  describe('code型を表示する場合', () => {
    test('型名を角括弧で囲む', () => {
      const argument: FunctionParameter = {
        name: 'behavior',
        kind: 'named',
        optional: true,
        description: '',
        code: [],
      };

      const markdown = functionMarkdown('helper', {
        documentation: { description: '', reply: '', return: '', example: '' },
        args: [argument],
      });

      expect(markdown).toContain('- `$behavior? [code]:` ');
    });

    test('許可値の引用符とバックスラッシュをエスケープする', () => {
      const argument: FunctionParameter = {
        name: 'behavior',
        kind: 'named',
        optional: true,
        description: '',
        code: ['call_original', "a'b", 'a\\b'],
      };

      const markdown = functionMarkdown('helper', {
        documentation: { description: '', reply: '', return: '', example: '' },
        args: [argument],
      });

      expect(markdown).toContain("[code | 'call_original' | 'a\\'b' | 'a\\\\b']");
    });
  });

  describe('複数の引数を表示する場合', () => {
    test('引数の名前と説明を別々の索引から照合せず、その引数の情報を表示する', () => {
      const comment = { description: '', reply: '', return: '', example: '' };
      const first: FunctionParameter = {
        kind: 'positional',
        position: 1,
        optional: false,
        description: 'first',
        code: null,
      };
      const second: FunctionParameter = {
        kind: 'named',
        name: 'option',
        optional: true,
        description: 'second',
        code: ['skip'],
      };

      const markdown = functionMarkdown('helper', {
        documentation: comment,
        args: [first, second],
      });

      expect(markdown).toContain('- `$1:` first');
      expect(markdown).toContain("- `$option? [code | 'skip']:` second");
    });
  });
});
