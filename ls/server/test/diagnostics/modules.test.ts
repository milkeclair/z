import { describe, expect, test } from 'vitest';
import { moduleBuiltins } from '../../src/diagnostics/modules';
import { parse, simpleCommandFromItem } from '../zshParser/parser/helper';

describe('moduleBuiltins', () => {
  describe('オプションの指定を読む場合', () => {
    test('オプション終端以降はモジュール名として扱う', () => {
      const parsed = parse('zmodload -- zsh/system zsh/zpty\n');
      const { syntax } = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);

      expect(moduleBuiltins(syntax)).toEqual([
        'syserror',
        'sysopen',
        'sysread',
        'sysseek',
        'syswrite',
        'zsystem',
        'zpty',
      ]);
    });

    test('既知でないオプションを含む場合は推測しない', () => {
      const parsed = parse('zmodload -i -Z zsh/zpty\n');
      const { syntax } = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);

      expect(moduleBuiltins(syntax)).toEqual([]);
    });
  });

  describe('機能の追加と削除を読む場合', () => {
    test('再追加した機能は最後に列挙する', () => {
      const parsed = parse('zmodload -F fixture/module b:first +b:second -b:first +b:first\n');
      const { syntax } = simpleCommandFromItem(parsed.ast.syntax.body.items[0]);

      expect(moduleBuiltins(syntax)).toEqual(['second', 'first']);
    });
  });
});
