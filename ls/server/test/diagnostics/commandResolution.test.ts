import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics } from '../support/callDiagnostics';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture();

beforeAll(async () => {
  const environment = await fixture.initialize();

  expect(environment.kind).toBe('available');
});

afterAll(() => fixture.closeShell());

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanupProjects();
});

describe('validateTextDocument', () => {
  describe('シェル環境のbuiltinや外部コマンドを解決する場合', () => {
    test('シェルのbuiltinを解決する', () => {
      const source = 'print x\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('外部コマンドを解決する', () => {
      const source = 'env\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('シェル関数を解決する', () => {
      const source = 'fixture-shell-function\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('autoload関数を解決する', () => {
      const source = 'fixture-shell-autoload\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('シェル環境のaliasを解決する場合', () => {
    test('通常のaliasを解決する', () => {
      const source = 'fixture-shell-alias\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('suffix aliasを解決する', () => {
      const source = 'file.fixture_suffix\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('project内のaliasとautoload宣言を解決する場合', () => {
    test('project内の通常aliasを解決する', () => {
      const source = "alias fixture-local='print x'\nfixture-local\n";

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('project内のglobal aliasを解決する', () => {
      const source = "alias -g FIXTURE_LOCAL='one two'\ngreet FIXTURE_LOCAL\n";

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('project内のsuffix aliasを解決する', () => {
      const source = 'alias -s fixture_local=print\nfile.fixture_local\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('project内のautoload宣言を解決する', () => {
      const source = 'autoload -Uz fixture-local-autoload\nfixture-local-autoload\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('commandとbuiltinによって解決経路が変わる場合', () => {
    test('builtin修飾子の後のコマンドを解決する', () => {
      const source = 'builtin print x\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('commandの照会対象を未定義として診断しない', () => {
      const source = 'command -v fixture-missing-command\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('command -pでは現在のPATHから未定義と断定しない', () => {
      const project = fixture.prepare('command -p fixture-missing-command\n');

      expect(callDiagnostics(validateTextDocument(project))).toEqual([]);
    });

    test('引用されたalias名と明示modifierを区別する', () => {
      const project = fixture.prepare("'fixture-shell-alias'\n");

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
      const project2 = fixture.prepare('builtin greet\n');

      const diagnostics2 = validateTextDocument(project2);

      expect(callDiagnostics(diagnostics2)).toMatchObject([{ code: 'undefined-command' }]);
      const project3 = fixture.prepare('command greet\n');

      const diagnostics3 = validateTextDocument(project3);

      expect(callDiagnostics(diagnostics3)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('読み込んだシステムmoduleのbuiltinを解決する場合', () => {
    test('zsh/zptyのzptyを解決する', () => {
      const module = 'zsh/zpty';
      const command = 'zpty';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('zsh/zselectのzselectを解決する', () => {
      const module = 'zsh/zselect';
      const command = 'zselect';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('zsh/systemのsysreadを解決する', () => {
      const module = 'zsh/system';
      const command = 'sysread';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('zsh/systemのzsystemを解決する', () => {
      const module = 'zsh/system';
      const command = 'zsystem';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('読み込んだネットワークや日時moduleのbuiltinを解決する場合', () => {
    test('zsh/net/tcpのztcpを解決する', () => {
      const module = 'zsh/net/tcp';
      const command = 'ztcp';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('zsh/datetimeのstrftimeを解決する', () => {
      const module = 'zsh/datetime';
      const command = 'strftime';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('moduleが読み込まれていない場合', () => {
    test('読み込み宣言のないmodule builtinは未定義として残す', () => {
      const commands = ['zpty', 'zselect', 'sysread', 'zsystem'];
      const project = fixture.prepare(`${commands.join('\n')}\n`);
      const expected = [];

      for (const command of commands) {
        expected.push({
          code: 'undefined-command',
          message: `${command} is not defined in the project or shell environment.`,
        });
      }

      expect(callDiagnostics(validateTextDocument(project))).toMatchObject(expected);
    });

    test('アンロード指定を読み込み宣言にしない', () => {
      const option = '-u';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('存在確認を読み込み宣言にしない', () => {
      const option = '-e';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('一覧表示を読み込み宣言にしない', () => {
      const option = '-L';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('依存関係の照会を読み込み宣言にしない', () => {
      const option = '-d';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('featureの照会だけでは組み込まれない場合', () => {
    test('feature一覧を読み込み宣言にしない', () => {
      const option = '-Fl';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('featureの有効一覧を読み込み宣言にしない', () => {
      const option = '-FL';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('featureの存在確認を読み込み宣言にしない', () => {
      const option = '-Fe';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('moduleの具体的な名前と修飾子を解決する場合', () => {
    test('builtin修飾子を含む静的なmodule名を解決する', () => {
      const source = 'builtin zmodload -is -- "zsh/zpty"\nzpty\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('module builtinのautoload指定を解決する', () => {
      const source = 'zmodload -ab fixture/module fixture-module-builtin\nfixture-module-builtin\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('module builtinのfeature autoloadを解決する', () => {
      const source =
        'zmodload -Fa fixture/module +b:fixture-module-builtin\nfixture-module-builtin\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('有効化したmodule builtinを解決する', () => {
      const source = 'zmodload -F zsh/system b:sysread -b:zsystem\nsysread\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('module名を静的に解決できない場合', () => {
    test('動的なmodule名を読み込んだと断定しない', () => {
      const source = 'zmodload "$module"\nzpty\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('未知のmoduleを読み込んだと断定しない', () => {
      const source = 'zmodload fixture/unknown\nzpty\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('feature指定でbuiltinが有効にならない場合', () => {
    test('明示的に無効化した別のbuiltinを解決しない', () => {
      const source = 'zmodload -F zsh/system b:sysread -b:zsystem\nzsystem\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('feature名がない指定でbuiltinを有効にしない', () => {
      const source = 'zmodload -F zsh/zpty\nzpty\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('有効化直後に無効化したbuiltinを解決しない', () => {
      const source = 'zmodload -F zsh/system b:sysread -b:sysread\nsysread\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('module読み込みが実行されない構文を読む場合', () => {
    test('command -vの照会をmodule読み込みとみなさない', () => {
      const source = 'command -v zmodload zsh/zpty\nzpty\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('printの引数をmodule読み込みとみなさない', () => {
      const source = 'print zmodload zsh/zpty\nzpty\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('module builtinの呼び出しを解決する場合', () => {
    test('module builtinでもbuiltinとcommandの解決規則を維持する', () => {
      const environment = fixture.environment();

      const declaration = 'zmodload zsh/zpty\n';

      const project = fixture.prepare(`${declaration}builtin zpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
      const project2 = fixture.prepare(`${declaration}command zpty\n`);

      const diagnostics2 = validateTextDocument(project2);

      expect(callDiagnostics(diagnostics2)).toMatchObject([{ code: 'undefined-command' }]);

      if (environment.kind !== 'available') {
        throw new Error('shell unavailable');
      }

      const project3 = fixture.prepare(`${declaration}command zpty\n`, {
        definitions: '',
        environment: { ...environment, commandBuiltins: true },
      });

      const diagnostics3 = validateTextDocument(project3);

      expect(callDiagnostics(diagnostics3)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('実行ファイルのパスと実行権限を確認する場合', () => {
    test('絶対パス・workspaceからの相対パスは実行権限も確認する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('./tool\n');
      fs.writeFileSync(path.join(project.root, 'tool'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
      const next = refreshDiagnosticSnapshot({ snapshot: project.snapshot, environment });

      const diagnostics2 = validateTextDocument({
        diagnostics: next,
        textDocument: project.textDocument,
      });

      expect(callDiagnostics(diagnostics2)).toEqual([]);
      const nonExecutableMode = 0o644;
      fs.chmodSync(path.join(project.root, 'tool'), nonExecutableMode);
      const unavailable = refreshDiagnosticSnapshot({ snapshot: project.snapshot, environment });

      const diagnostics3 = validateTextDocument({
        diagnostics: unavailable,
        textDocument: project.textDocument,
      });

      expect(callDiagnostics(diagnostics3)).toEqual([]);
      const absolute = TextDocument.create(
        project.textDocument.uri,
        'shellscript',
        2,
        `${path.join(project.root, 'tool')}\n`,
      );
      const { diagnostics: checked } = analyzeFixture({
        projectRoot: project.root,
        documents: [absolute],
        environment,
        previous: { snapshot: project.snapshot },
      });

      const diagnostics4 = validateTextDocument({ diagnostics: checked, textDocument: absolute });

      expect(callDiagnostics(diagnostics4)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('動的なパスやコマンド名を読む場合', () => {
    test('cwd依存の相対パスを未定義と断定しない', () => {
      const source = './fixture-elsewhere\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('ホームディレクトリに依存するパスを未定義と断定しない', () => {
      const source = '~/bin/fixture-elsewhere\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('イコール展開を含むコマンド名を未定義と断定しない', () => {
      const source = '=fixture-command\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });

    test('グロブによるコマンド名を未定義と断定しない', () => {
      const source = 'fixture-*\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toEqual([]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('コマンドが存在しないか環境取得できない場合', () => {
    test('一般名の未定義コマンドを診断する', () => {
      const source = 'fixture-missing-command\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('z名の未定義コマンドも同じコードで診断する', () => {
      const source = 'z.fixture.missing\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('環境取得失敗時も既知関数の診断を続け、未解決名をエラーと断定しない', () => {
      const project = fixture.prepare('greet one\nfixture-unknown\n', {
        environment: { kind: 'unavailable', reason: 'timeout' },
      });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });
  });
});
