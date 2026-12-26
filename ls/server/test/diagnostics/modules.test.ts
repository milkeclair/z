import { describe, expect, test } from 'vitest';
import { moduleBuiltins } from '../../src/diagnostics/modules';
import { parseSource } from '../support/parseSource';
import { requireFirstCommand } from '../support/requireFirstCommand';

describe('moduleBuiltins', () => {
  describe('オプションの指定を読む場合', () => {
    test('オプション終端以降はモジュール名として扱う', () => {
      const parsed = parseSource('zmodload -- zsh/system zsh/zpty\n');
      const { syntax } = requireFirstCommand(parsed.ast.syntax.body);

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
      const parsed = parseSource('zmodload -i -Z zsh/zpty\n');
      const { syntax } = requireFirstCommand(parsed.ast.syntax.body);

      expect(moduleBuiltins(syntax)).toEqual([]);
    });
  });

  describe('機能の追加と削除を読む場合', () => {
    test('再追加した機能は最後に列挙する', () => {
      const parsed = parseSource(
        'zmodload -F fixture/module b:first +b:second -b:first +b:first\n',
      );
      const { syntax } = requireFirstCommand(parsed.ast.syntax.body);

      expect(moduleBuiltins(syntax)).toEqual(['second', 'first']);
    });
  });
});
