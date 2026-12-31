import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics } from '../support/callDiagnostics';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture();

function expectResolved(source: string): void {
  expect(fixture.calls(source)).toEqual([]);
}

function expectUndefined(source: string): void {
  expect(fixture.calls(source)).toMatchObject([{ code: 'undefined-command' }]);
}

describe('validateTextDocument', () => {
  describe('シェル環境のbuiltinや外部コマンドを解決する場合', () => {
    test('シェルのbuiltinを解決する', () => expectResolved('print x\n'));

    test('外部コマンドを解決する', () => expectResolved('env\n'));

    test('シェル関数を解決する', () => expectResolved('fixture-shell-function\n'));

    test('autoload関数を解決する', () => expectResolved('fixture-shell-autoload\n'));
  });
});

describe('validateTextDocument', () => {
  describe('シェル環境のaliasを解決する場合', () => {
    test('通常のaliasを解決する', () => expectResolved('fixture-shell-alias\n'));

    test('suffix aliasを解決する', () => expectResolved('file.fixture_suffix\n'));
  });
});

describe('validateTextDocument', () => {
  describe('project内のaliasとautoload宣言を解決する場合', () => {
    test('project内の通常aliasを解決する', () =>
      expectResolved("alias fixture-local='print x'\nfixture-local\n"));

    test('project内のglobal aliasを解決する', () =>
      expectResolved("alias -g FIXTURE_LOCAL='one two'\ngreet FIXTURE_LOCAL\n"));

    test('project内のsuffix aliasを解決する', () =>
      expectResolved('alias -s fixture_local=print\nfile.fixture_local\n'));

    test('project内のautoload宣言を解決する', () =>
      expectResolved('autoload -Uz fixture-local-autoload\nfixture-local-autoload\n'));
  });
});

describe('validateTextDocument', () => {
  describe('commandとbuiltinによって解決経路が変わる場合', () => {
    test('builtin修飾子の後のコマンドを解決する', () => expectResolved('builtin print x\n'));

    test('commandの照会対象を未定義として診断しない', () =>
      expectResolved('command -v fixture-missing-command\n'));

    test('command -pでは現在のPATHから未定義と断定しない', () => {
      const project = fixture.prepare('command -p fixture-missing-command\n');

      expect(callDiagnostics(validateTextDocument(project))).toEqual([]);
    });

    test('引用されたalias名と明示modifierを区別する', () => {
      expect(fixture.calls("'fixture-shell-alias'\n")).toMatchObject([
        { code: 'undefined-command' },
      ]);
      expect(fixture.calls('builtin greet\n')).toMatchObject([{ code: 'undefined-command' }]);
      expect(fixture.calls('command greet\n')).toMatchObject([{ code: 'undefined-command' }]);
    });
  });
});

describe('validateTextDocument', () => {
  describe('module builtinの呼び出しを解決する場合', () => {
    test('module builtinでもbuiltinとcommandの解決規則を維持する', () => {
      const environment = fixture.environment();

      const declaration = 'zmodload zsh/zpty\n';

      expect(fixture.calls(`${declaration}builtin zpty\n`)).toEqual([]);
      expect(fixture.calls(`${declaration}command zpty\n`)).toMatchObject([
        { code: 'undefined-command' },
      ]);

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
    test('cwd依存の相対パスを未定義と断定しない', () => expectResolved('./fixture-elsewhere\n'));

    test('ホームディレクトリに依存するパスを未定義と断定しない', () =>
      expectResolved('~/bin/fixture-elsewhere\n'));

    test('イコール展開を含むコマンド名を未定義と断定しない', () =>
      expectResolved('=fixture-command\n'));

    test('グロブによるコマンド名を未定義と断定しない', () => expectResolved('fixture-*\n'));
  });
});

describe('validateTextDocument', () => {
  describe('コマンドが存在しないか環境取得できない場合', () => {
    test('一般名の未定義コマンドを診断する', () => expectUndefined('fixture-missing-command\n'));

    test('z名の未定義コマンドも同じコードで診断する', () => expectUndefined('z.fixture.missing\n'));

    test('環境取得失敗時も既知関数の診断を続け、未解決名をエラーと断定しない', () => {
      const project = fixture.prepare('greet one\nfixture-unknown\n', {
        environment: { kind: 'unavailable', reason: 'timeout' },
      });

      const diagnostics = validateTextDocument(project);

      expect(callDiagnostics(diagnostics)).toMatchObject([{ code: 'missing-positional-argument' }]);
    });
  });
});
