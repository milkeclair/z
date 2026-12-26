import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import type { DiagnosticSnapshot } from '../../src/diagnosticSnapshot/model';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import * as calls from '../../src/diagnostics/calls';
import { emptyShellEnvironment } from '../../src/diagnostics/shellEnvironment';
import type { FunctionSnapshot } from '../../src/refreshFunctions/main';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { createDiagnosticFixture } from '../support/diagnosticFixture';

const fixture = createDiagnosticFixture({ definitionFile: 'definitions.zsh', zshrc: '' });

beforeAll(async () => {
  const environment = await fixture.initialize();

  expect(environment.kind).toBe('available');
});

afterAll(() => fixture.closeShell());

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanupProjects();
});

const original =
  '# Original docs\n# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\nsecond() { : }\n';

type DiagnosticState = {
  readonly snapshot: FunctionSnapshot;
  readonly diagnostics: DiagnosticSnapshot;
};

function refreshDefinition({
  project,
  text,
  previous = project,
  version = 1,
}: {
  readonly project: ReturnType<typeof fixture.prepare>;
  readonly text: string;
  readonly previous?: DiagnosticState;
  readonly version?: number;
}): DiagnosticState {
  const changed = TextDocument.create(project.definitionUri, 'shellscript', version, text);
  const snapshot = refreshFunctionSnapshot({
    projectRoot: project.root,
    documents: [project.textDocument, changed],
    previous: previous.snapshot,
  });

  return {
    snapshot,
    diagnostics: refreshDiagnosticSnapshot({
      snapshot,
      environment: fixture.environment(),
      previous: previous.diagnostics,
    }),
  };
}

function parity(revision: DiagnosticState): void {
  const fresh = refreshDiagnosticSnapshot({
    snapshot: revision.snapshot,
    environment: fixture.environment(),
  });

  expect([...revision.diagnostics.files.keys()]).toEqual([...fresh.files.keys()]);

  for (const [uri, report] of revision.diagnostics.files) {
    expect(report.items).toEqual(fresh.files.get(uri)?.items);
  }
}

function messages(revision: DiagnosticState, uri: string): string[] {
  return revision.diagnostics.files.get(uri)?.items.map((item) => item.message) ?? [];
}

// 宣言の契約が変われば、未編集の呼び出し元の報告とIDを作り直す。
function expectCallerInvalidation({
  before,
  after,
  caller,
}: {
  readonly before: string;
  readonly after: string;
  readonly caller: string;
}): void {
  const project = fixture.prepare(caller, { definitions: before });
  const uri = project.textDocument.uri;
  const previous = project.diagnostics.files.get(uri);

  const next = refreshDefinition({ project, text: after });
  const report = next.diagnostics.files.get(uri);

  expect(previous).toBeDefined();
  expect(report).toBeDefined();
  expect(report).not.toBe(previous);
  expect(report?.resultId).not.toBe(previous?.resultId);
  parity(next);
}

describe('refreshDiagnosticSnapshot', () => {
  describe('引数仕様を変更しない定義編集の場合', () => {
    test('本文編集で宣言位置が動いても未編集callerを再利用し、変更ファイルの使用状況は更新する', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const spy = vi.spyOn(calls, 'analyzeCalls');
      const next = refreshDefinition({ project, text: original.replace('print "$1" "$2"', ':') });

      expect(next.snapshot.targets).not.toBe(project.snapshot.targets);
      expect(next.snapshot.targets.get('second')?.[0].nameNode.range.start.offset).not.toBe(
        project.snapshot.targets.get('second')?.[0].nameNode.range.start.offset,
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(next.diagnostics.files.get(project.textDocument.uri)).toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      expect(next.diagnostics.files.get(project.textDocument.uri)?.resultId).toBe(
        project.diagnostics.files.get(project.textDocument.uri)?.resultId,
      );
      expect(next.diagnostics.targets).toBe(next.snapshot.targets);
      expect(next.diagnostics.files.get(project.definitionUri)?.source.file).toBe(
        next.snapshot.hydrator.files.get('definitions.zsh'),
      );
      expect(project.diagnostics.files.get(project.definitionUri)?.items).toEqual([]);
      expect(next.diagnostics.files.get(project.definitionUri)?.items).toMatchObject([
        {
          code: 'unused-argument',
          message: "Argument '$1' is never used.",
          range: { start: { line: 1, character: 2 }, end: { line: 1, character: 4 } },
        },
        {
          code: 'unused-argument',
          message: "Argument '$2' is never used.",
          range: { start: { line: 2, character: 2 }, end: { line: 2, character: 4 } },
        },
      ]);
      parity(next);
    });

    test('説明文と位置の変更をhover/定義へ反映しながらcaller診断を再利用する', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const editedSource = original.replace(
        '# Original docs',
        '# Edited documentation\n# Additional explanation',
      );
      const next = refreshDefinition({ project, text: editedSource });

      expect(next.diagnostics.files.get(project.textDocument.uri)).toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      const documents = new Map([[project.textDocument.uri, project.textDocument]]);
      const params = {
        textDocument: { uri: project.textDocument.uri },
        position: { line: 0, character: 2 },
      };

      const hover = zHover({ params, documents, snapshot: next.snapshot });

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('Edited documentation') },
      });
      const definition = zDefinition({ params, documents, snapshot: next.snapshot });

      const definitionLine =
        editedSource.slice(0, editedSource.indexOf('greet()')).split('\n').length - 1;

      expect(definition).toMatchObject({
        uri: project.definitionUri,
        range: { start: { line: definitionLine, character: 0 } },
      });
      parity(next);
    });
  });

  describe('引数仕様を変更する場合', () => {
    test('位置番号の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $1: first\ngreet() { print "$1" }\n',
        after: '# $2: second\ngreet() { print "$2" }\n',
        caller: 'greet one\n',
      });
    });

    test('必須から任意への変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $2: second\ngreet() { print "$2" }\n',
        after: '# $2?: second\ngreet() { print "$2" }\n',
        caller: 'greet one\n',
      });
    });

    test('名前付き引数名の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $option: value\ngreet() { print "$option" }\n',
        after: '# $other: value\ngreet() { print "$other" }\n',
        caller: 'greet option=value\n',
      });
    });

    test('引数種類の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $1: first\ngreet() { print "$1" }\n',
        after: '# $option: value\ngreet() { print "$option" }\n',
        caller: 'greet one\n',
      });
    });

    test('可変長引数の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $@: all\ngreet() { print "$@" }\n',
        after: '# $*: all\ngreet() { print "$*" }\n',
        caller: 'greet\n',
      });
    });

    test('引数宣言の順序変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\n',
        after: '# $2: second\n# $1: first\ngreet() { print "$1" "$2" }\n',
        caller: 'greet\n',
      });
    });
  });

  describe('呼び出せる関数の集合が変わる場合', () => {
    test('関数名の変更で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: 'greet() { : }\n',
        after: 'renamed() { : }\n',
        caller: 'greet\n',
      });
    });

    test('関数の追加で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: '',
        after: 'greet() { : }\n',
        caller: 'greet\n',
      });
    });

    test('関数の削除で呼び出し元を再診断する', () => {
      expectCallerInvalidation({
        before: 'greet() { : }\n',
        after: '',
        caller: 'greet\n',
      });
    });
  });

  describe('関数の解決順序が変わる場合', () => {
    test('同名定義の順序変更で解決先の引数仕様を再評価する', () => {
      const first = '# $1: first\ngreet() { print "$1" }\n';
      const second = '# $2: second\ngreet() { print "$2" }\n';
      const project = fixture.prepare('greet one\n', { definitions: first + second });

      expect(messages(project, project.textDocument.uri)).toEqual([]);
      const next = refreshDefinition({ project, text: second + first });

      expect(messages(next, project.textDocument.uri)).toContain(
        'Missing required argument(s): $2',
      );
      parity(next);
    });

    test('定義ファイルの移動でグローバル候補が変わる場合を検出する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one\n', {
        definitions: '# $1: first\ngreet() { print "$1" }\n',
      });
      fs.writeFileSync(
        path.join(project.root, 'later.zsh'),
        '# $2: second\ngreet() { print "$2" }\n',
      );
      const snapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [project.textDocument],
        previous: project.snapshot,
      });
      const diagnostics = refreshDiagnosticSnapshot({
        snapshot,
        environment,
        previous: project.diagnostics,
      });
      fs.renameSync(fileURLToPath(project.definitionUri), path.join(project.root, 'z-last.zsh'));
      const movedSnapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [project.textDocument],
        previous: snapshot,
      });
      const moved = {
        snapshot: movedSnapshot,
        diagnostics: refreshDiagnosticSnapshot({
          snapshot: movedSnapshot,
          environment,
          previous: diagnostics,
        }),
      };

      expect(messages(moved, project.textDocument.uri)).toContain(
        'Missing required argument(s): $2',
      );
      parity(moved);
    });
  });

  describe('定義の所属するファイルが変わる場合', () => {
    test('引数仕様が同じでも候補URIの変更では再診断する', () => {
      const environment = fixture.environment();

      const project = fixture.prepare('greet one\n', { definitions: original });
      fs.renameSync(fileURLToPath(project.definitionUri), path.join(project.root, 'moved.zsh'));
      const snapshot = refreshFunctionSnapshot({
        projectRoot: project.root,
        documents: [project.textDocument],
        previous: project.snapshot,
      });
      const next = {
        snapshot,
        diagnostics: refreshDiagnosticSnapshot({
          snapshot,
          environment,
          previous: project.diagnostics,
        }),
      };

      expect(snapshot.targets.get('greet')?.[0].location.uri).not.toBe(
        project.snapshot.targets.get('greet')?.[0].location.uri,
      );
      expect(next.diagnostics.files.get(project.textDocument.uri)).not.toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      expect(messages(next, project.textDocument.uri)).toEqual(
        messages(project, project.textDocument.uri),
      );
      parity(next);
    });
  });

  describe('シェルの宣言と実行環境が変わる場合', () => {
    test('alias/autoloadコンテキストの変化を再診断へ反映する', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const alias = refreshDefinition({ project, text: `alias greet='print value'\n${original}` });

      expect(alias.diagnostics.context).not.toBe(project.diagnostics.context);
      expect(alias.diagnostics.files.get(project.textDocument.uri)).not.toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      expect(messages(alias, project.textDocument.uri)).toEqual([]);
      parity(alias);
      const unknown = fixture.prepare('cache_future_autoload\n', {
        definitions: 'greet() { : }\n',
      });
      const autoload = refreshDefinition({
        project: unknown,
        text: 'autoload -Uz cache_future_autoload\ngreet() { : }\n',
      });

      expect(messages(unknown, unknown.textDocument.uri)).toContain(
        'cache_future_autoload is not defined in the project or shell environment.',
      );
      expect(messages(autoload, unknown.textDocument.uri)).toEqual([]);
      parity(autoload);
    });

    test('実行環境が変われば同一targetsでも再診断する', () => {
      const project = fixture.prepare('cache_unknown_command\n', { definitions: '' });
      const next = refreshDiagnosticSnapshot({
        snapshot: project.snapshot,
        environment: emptyShellEnvironment(),
        previous: project.diagnostics,
      });

      expect(next.files.get(project.textDocument.uri)).not.toBe(
        project.diagnostics.files.get(project.textDocument.uri),
      );
      expect(next.files.get(project.textDocument.uri)?.items).toEqual([]);
    });
  });

  describe('連続編集で古い契約が残らない場合', () => {
    test('引数仕様を変えて元に戻してもfresh結果と一致し、過去targetsを保持しない', () => {
      const project = fixture.prepare('greet one\n', { definitions: original });
      const changed = refreshDefinition({
        project,
        text: original.replace('$2: second', '$2?: second'),
      });
      const restored = refreshDefinition({
        project,
        text: original,
        previous: changed,
        version: 2,
      });

      expect(messages(restored, project.textDocument.uri)).toEqual(
        messages(project, project.textDocument.uri),
      );
      expect(restored.diagnostics.targets).toBe(restored.snapshot.targets);
      expect(restored.diagnostics.targets).not.toBe(project.snapshot.targets);
      parity(changed);
      parity(restored);
    });
  });
});
