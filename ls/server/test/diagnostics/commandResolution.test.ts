import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { emptyShellEnvironment } from '../../src/diagnostics/shellEnvironment';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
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

const semantic = (items: ReturnType<typeof validateTextDocument>) =>
  items.filter((item) =>
    ['missing-positional-argument', 'missing-named-argument', 'undefined-command'].includes(
      item.code ?? '',
    ),
  );

describe('validateTextDocument', () => {
  describe('シェル環境のbuiltinや外部コマンドを解決する場合', () => {
    test('シェルのbuiltinを解決する', () => {
      const source = 'print x\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('外部コマンドを解決する', () => {
      const source = 'env\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('シェル関数を解決する', () => {
      const source = 'fixture-shell-function\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('autoload関数を解決する', () => {
      const source = 'fixture-shell-autoload\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });
  });

  describe('aliasやプロジェクト内の宣言を解決する場合', () => {
    test('通常のaliasを解決する', () => {
      const source = 'fixture-shell-alias\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('suffix aliasを解決する', () => {
      const source = 'file.fixture_suffix\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('projectのalias・global/suffix alias・autoload宣言を解決する', () => {
      for (const source of [
        "alias fixture-local='print x'\nfixture-local\n",
        "alias -g FIXTURE_LOCAL='one two'\ngreet FIXTURE_LOCAL\n",
        'alias -s fixture_local=print\nfile.fixture_local\n',
        'autoload -Uz fixture-local-autoload\nfixture-local-autoload\n',
      ]) {
        const project = fixture.prepare(source);

        const diagnostics = validateTextDocument(project);

        expect(semantic(diagnostics)).toEqual([]);
      }
    });
  });

  describe('commandとbuiltinによって解決経路が変わる場合', () => {
    test('builtin修飾子の後のコマンドを解決する', () => {
      const source = 'builtin print x\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('commandの照会対象を未定義として診断しない', () => {
      const source = 'command -v fixture-missing-command\n';

      const project = fixture.prepare(source);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('command -pでは現在のPATHから未定義と断定しない', () => {
      const project = fixture.prepare('command -p fixture-missing-command\n');

      expect(semantic(validateTextDocument(project))).toEqual([]);
    });

    test('引用されたalias名と明示modifierを区別する', () => {
      const project = fixture.prepare("'fixture-shell-alias'\n");

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
      const project2 = fixture.prepare('builtin greet\n');

      const diagnostics2 = validateTextDocument(project2);

      expect(semantic(diagnostics2)).toMatchObject([{ code: 'undefined-command' }]);
      const project3 = fixture.prepare('command greet\n');

      const diagnostics3 = validateTextDocument(project3);

      expect(semantic(diagnostics3)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });

  describe('読み込んだシステムmoduleのbuiltinを解決する場合', () => {
    test('zsh/zptyのzptyを解決する', () => {
      const module = 'zsh/zpty';
      const command = 'zpty';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('zsh/zselectのzselectを解決する', () => {
      const module = 'zsh/zselect';
      const command = 'zselect';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('zsh/systemのsysreadを解決する', () => {
      const module = 'zsh/system';
      const command = 'sysread';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('zsh/systemのzsystemを解決する', () => {
      const module = 'zsh/system';
      const command = 'zsystem';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });
  });

  describe('読み込んだネットワークや日時moduleのbuiltinを解決する場合', () => {
    test('zsh/net/tcpのztcpを解決する', () => {
      const module = 'zsh/net/tcp';
      const command = 'ztcp';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });

    test('zsh/datetimeのstrftimeを解決する', () => {
      const module = 'zsh/datetime';
      const command = 'strftime';

      const project = fixture.prepare(`zmodload ${module}\n${command}\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
    });
  });

  describe('moduleが読み込まれていない場合', () => {
    test('読み込み宣言のないmodule builtinは未定義として残す', () => {
      const project = fixture.prepare('zpty\nzselect\nsysread\nzsystem\n');

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toHaveLength(4);
    });

    test('アンロード指定を読み込み宣言にしない', () => {
      const option = '-u';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('存在確認を読み込み宣言にしない', () => {
      const option = '-e';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('一覧表示を読み込み宣言にしない', () => {
      const option = '-L';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('依存関係の照会を読み込み宣言にしない', () => {
      const option = '-d';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });

  describe('featureの照会だけでは組み込まれない場合', () => {
    test('feature一覧を読み込み宣言にしない', () => {
      const option = '-Fl';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('featureの有効一覧を読み込み宣言にしない', () => {
      const option = '-FL';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('featureの存在確認を読み込み宣言にしない', () => {
      const option = '-Fe';

      const project = fixture.prepare(`zmodload ${option} zsh/zpty\nzpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
    });
  });

  describe('moduleの具体的な名前と修飾子を解決する場合', () => {
    test('静的なmodule名とbuiltinのautoload・feature指定を解決する', () => {
      for (const source of [
        'builtin zmodload -is -- "zsh/zpty"\nzpty\n',
        'zmodload -ab fixture/module fixture-module-builtin\nfixture-module-builtin\n',
        'zmodload -Fa fixture/module +b:fixture-module-builtin\nfixture-module-builtin\n',
        'zmodload -F zsh/system b:sysread -b:zsystem\nsysread\n',
      ]) {
        const project = fixture.prepare(source);

        const diagnostics = validateTextDocument(project);

        expect(semantic(diagnostics)).toEqual([]);
      }

      for (const source of [
        'zmodload "$module"\nzpty\n',
        'zmodload fixture/unknown\nzpty\n',
        'zmodload -F zsh/system b:sysread -b:zsystem\nzsystem\n',
        'zmodload -F zsh/zpty\nzpty\n',
        'zmodload -F zsh/system b:sysread -b:sysread\nsysread\n',
        'command -v zmodload zsh/zpty\nzpty\n',
        'print zmodload zsh/zpty\nzpty\n',
      ]) {
        const project2 = fixture.prepare(source);

        const diagnostics2 = validateTextDocument(project2);

        expect(semantic(diagnostics2)).toMatchObject([{ code: 'undefined-command' }]);
      }
    });

    test('module builtinでもbuiltinとcommandの解決規則を維持する', () => {
      const environment = fixture.environment();

      const declaration = 'zmodload zsh/zpty\n';

      const project = fixture.prepare(`${declaration}builtin zpty\n`);

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toEqual([]);
      const project2 = fixture.prepare(`${declaration}command zpty\n`);

      const diagnostics2 = validateTextDocument(project2);

      expect(semantic(diagnostics2)).toMatchObject([{ code: 'undefined-command' }]);

      if (environment.kind !== 'available') {
        throw new Error('shell unavailable');
      }

      const project3 = fixture.prepare(`${declaration}command zpty\n`, {
        definitions: '',
        environment: { ...environment, commandBuiltins: true },
      });

      const diagnostics3 = validateTextDocument(project3);

      expect(semantic(diagnostics3)).toEqual([]);
    });
  });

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

      expect(semantic(diagnostics2)).toEqual([]);
      fs.chmodSync(path.join(project.root, 'tool'), 0o644);
      const unavailable = refreshDiagnosticSnapshot({ snapshot: project.snapshot, environment });

      const diagnostics3 = validateTextDocument({
        diagnostics: unavailable,
        textDocument: project.textDocument,
      });

      expect(semantic(diagnostics3)).toEqual([]);
      const absolute = TextDocument.create(
        project.textDocument.uri,
        'shellscript',
        2,
        `${path.join(project.root, 'tool')}\n`,
      );
      const snapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [absolute],
        previous: project.snapshot,
      });
      const checked = refreshDiagnosticSnapshot({ snapshot, environment });

      const diagnostics4 = validateTextDocument({ diagnostics: checked, textDocument: absolute });

      expect(semantic(diagnostics4)).toMatchObject([{ code: 'undefined-command' }]);
    });

    test('動的なcommand wordやcwd依存の相対パスは未定義と断定しない', () => {
      for (const source of [
        './fixture-elsewhere\n',
        '~/bin/fixture-elsewhere\n',
        '=fixture-command\n',
        'fixture-*\n',
      ]) {
        const project = fixture.prepare(source);

        const diagnostics = validateTextDocument(project);

        expect(semantic(diagnostics)).toEqual([]);
      }
    });
  });

  describe('コマンドが存在しないか環境取得できない場合', () => {
    test('一般名とz名の未定義コマンドを同じルールで診断する', () => {
      for (const command of ['fixture-missing-command', 'z.fixture.missing']) {
        const project = fixture.prepare(`${command}\n`);

        const diagnostics = validateTextDocument(project);

        expect(semantic(diagnostics)).toMatchObject([{ code: 'undefined-command' }]);
      }
    });

    test('環境取得失敗時も既知関数の診断を続け、未解決名をエラーと断定しない', () => {
      const project = fixture.prepare('greet one\nfixture-unknown\n', {
        environment: emptyShellEnvironment(),
      });

      const diagnostics = validateTextDocument(project);

      expect(semantic(diagnostics)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });
  });
});
