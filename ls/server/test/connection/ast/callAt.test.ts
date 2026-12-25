import { describe, expect, test } from 'vitest';
import { callAt } from '../../../src/connection/ast/callAt';
import { createZshFileHydration } from '../../../src/zshHydrator';
import { locate } from '../../../src/zshParser/astTraversal/query';

function pathAt(source: string) {
  const offset = source.indexOf('¦');
  const content = source.replace('¦', '');
  const file = createZshFileHydration({ file: 'fixture.zsh', sourceFile: 'fixture.zsh', content });
  const location = locate(file.indexes.query, offset);

  return location?.kind === 'syntax' ? location.path : [];
}

describe('callAt', () => {
  describe('構文経路から呼び出しを選択する場合', () => {
    test('置換内のコマンドは外側ではなく最も内側の呼び出しを返す', () => {
      const command = callAt(pathAt('print $(gre¦et)'));

      expect(command?.syntax.commandName?.value).toBe('greet');
    });

    test('リダイレクト内では外側のコマンドを返さない', () => {
      expect(callAt(pathAt('print >pa¦th'))).toBeNull();
    });
  });
});
