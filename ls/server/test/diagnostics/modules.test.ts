import { describe, expect, test } from 'vitest';
import { moduleBuiltins } from '../../src/diagnostics/modules';
import { createDiagnosticFixture } from '../support/diagnosticFixture';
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

const fixture = createDiagnosticFixture();

function expectResolved(source: string): void {
  expect(fixture.calls(source)).toEqual([]);
}

function expectUndefined(source: string): void {
  expect(fixture.calls(source)).toMatchObject([{ code: 'undefined-command' }]);
}

describe('validateTextDocument', () => {
  describe('読み込んだシステムmoduleのbuiltinを解決する場合', () => {
    test('zsh/zptyのzptyを解決する', () => expectResolved('zmodload zsh/zpty\nzpty\n'));

    test('zsh/zselectのzselectを解決する', () => expectResolved('zmodload zsh/zselect\nzselect\n'));

    test('zsh/systemのsysreadを解決する', () => expectResolved('zmodload zsh/system\nsysread\n'));

    test('zsh/systemのzsystemを解決する', () => expectResolved('zmodload zsh/system\nzsystem\n'));
  });
});

describe('validateTextDocument', () => {
  describe('読み込んだネットワークや日時moduleのbuiltinを解決する場合', () => {
    test('zsh/net/tcpのztcpを解決する', () => expectResolved('zmodload zsh/net/tcp\nztcp\n'));

    test('zsh/datetimeのstrftimeを解決する', () =>
      expectResolved('zmodload zsh/datetime\nstrftime\n'));
  });
});

describe('validateTextDocument', () => {
  describe('moduleが読み込まれていない場合', () => {
    test('読み込み宣言のないmodule builtinは未定義として残す', () => {
      const commands = ['zpty', 'zselect', 'sysread', 'zsystem'];
      const diagnostics = fixture.calls(`${commands.join('\n')}\n`);
      const expected = [];

      for (const command of commands) {
        expected.push({
          code: 'undefined-command',
          message: `${command} is not defined in the project or shell environment.`,
        });
      }

      expect(diagnostics).toMatchObject(expected);
    });

    test('アンロード指定を読み込み宣言にしない', () =>
      expectUndefined('zmodload -u zsh/zpty\nzpty\n'));

    test('存在確認を読み込み宣言にしない', () => expectUndefined('zmodload -e zsh/zpty\nzpty\n'));

    test('一覧表示を読み込み宣言にしない', () => expectUndefined('zmodload -L zsh/zpty\nzpty\n'));

    test('依存関係の照会を読み込み宣言にしない', () =>
      expectUndefined('zmodload -d zsh/zpty\nzpty\n'));
  });
});

describe('validateTextDocument', () => {
  describe('featureの照会だけでは組み込まれない場合', () => {
    test('feature一覧を読み込み宣言にしない', () =>
      expectUndefined('zmodload -Fl zsh/zpty\nzpty\n'));

    test('featureの有効一覧を読み込み宣言にしない', () =>
      expectUndefined('zmodload -FL zsh/zpty\nzpty\n'));

    test('featureの存在確認を読み込み宣言にしない', () =>
      expectUndefined('zmodload -Fe zsh/zpty\nzpty\n'));
  });
});

describe('validateTextDocument', () => {
  describe('moduleの具体的な名前と修飾子を解決する場合', () => {
    test('builtin修飾子を含む静的なmodule名を解決する', () =>
      expectResolved('builtin zmodload -is -- "zsh/zpty"\nzpty\n'));

    test('module builtinのautoload指定を解決する', () =>
      expectResolved(
        'zmodload -ab fixture/module fixture-module-builtin\nfixture-module-builtin\n',
      ));

    test('module builtinのfeature autoloadを解決する', () => {
      const source =
        'zmodload -Fa fixture/module +b:fixture-module-builtin\nfixture-module-builtin\n';

      expect(fixture.calls(source)).toEqual([]);
    });

    test('有効化したmodule builtinを解決する', () =>
      expectResolved('zmodload -F zsh/system b:sysread -b:zsystem\nsysread\n'));
  });
});

describe('validateTextDocument', () => {
  describe('module名を静的に解決できない場合', () => {
    test('動的なmodule名を読み込んだと断定しない', () =>
      expectUndefined('zmodload "$module"\nzpty\n'));

    test('未知のmoduleを読み込んだと断定しない', () =>
      expectUndefined('zmodload fixture/unknown\nzpty\n'));
  });
});

describe('validateTextDocument', () => {
  describe('feature指定でbuiltinが有効にならない場合', () => {
    test('明示的に無効化した別のbuiltinを解決しない', () =>
      expectUndefined('zmodload -F zsh/system b:sysread -b:zsystem\nzsystem\n'));

    test('feature名がない指定でbuiltinを有効にしない', () =>
      expectUndefined('zmodload -F zsh/zpty\nzpty\n'));

    test('有効化直後に無効化したbuiltinを解決しない', () =>
      expectUndefined('zmodload -F zsh/system b:sysread -b:sysread\nsysread\n'));
  });
});

describe('validateTextDocument', () => {
  describe('module読み込みが実行されない構文を読む場合', () => {
    test('command -vの照会をmodule読み込みとみなさない', () =>
      expectUndefined('command -v zmodload zsh/zpty\nzpty\n'));

    test('printの引数をmodule読み込みとみなさない', () =>
      expectUndefined('print zmodload zsh/zpty\nzpty\n'));
  });
});
