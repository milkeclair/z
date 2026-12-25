import { describe, expect, test } from 'vitest';
import { declarationFacts } from '../../src/diagnostics/declarationFacts';
import { createZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

function commandSyntax(content: string) {
  const file = createZshFileHydration({ file: 'fixture.zsh', sourceFile: 'fixture.zsh', content });
  const command = findAll(file.analysis.ast, 'simpleCommand')[0];

  return command.syntax;
}

describe('declarationFacts', () => {
  describe('コマンドから静的な宣言を読み取る場合', () => {
    test('aliasはフラグの変更に従ってそれぞれの宣言種別を記録する', () => {
      const syntax = commandSyntax('alias normal=print -g GLOBAL=print -sg txt=cat -g NEXT=echo');

      expect(declarationFacts(syntax)).toEqual([
        { kind: 'aliases', name: 'normal' },
        { kind: 'globalAliases', name: 'GLOBAL' },
        { kind: 'suffixAliases', name: 'txt' },
        { kind: 'globalAliases', name: 'NEXT' },
      ]);
    });

    test('静的に解釈できない引数や値を伴わないaliasは宣言に加えない', () => {
      const syntax = commandSyntax('alias "$dynamic" existing static=print');

      expect(declarationFacts(syntax)).toEqual([{ kind: 'aliases', name: 'static' }]);
    });

    test('autoloadはオプションを除きファイル名を記録する', () => {
      const syntax = commandSyntax('autoload -Uz /path/to/first second +flag');

      expect(declarationFacts(syntax)).toEqual([
        { kind: 'autoloads', name: 'first' },
        { kind: 'autoloads', name: 'second' },
      ]);
    });

    test('zmodloadのfeature指定をbuiltinの宣言として記録する', () => {
      const syntax = commandSyntax('zmodload -F zsh/system b:sysread -b:zsystem');

      expect(declarationFacts(syntax)).toEqual([{ kind: 'builtins', name: 'sysread' }]);
    });

    test('他のコマンドは宣言のような引数を持っていても宣言に加えない', () => {
      expect(declarationFacts(commandSyntax('print alias=print'))).toEqual([]);
    });
  });
});
