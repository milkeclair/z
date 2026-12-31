import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { Lexer } from '../../src/zshParser/lexer';
import { createShellDocument } from '../support/shellDocument';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

function createSnapshotFixture(): string {
  return temporaryDirectories.create('z-function-snapshot-');
}

afterEach(() => {
  vi.restoreAllMocks();
  temporaryDirectories.cleanup();
});

describe('refreshFunctionSnapshot', () => {
  describe('接続ごとに空の関数索引を作る場合', () => {
    test('空の関数索引を別の接続と共有しない', () => {
      const first = refreshFunctionSnapshot({ projectRoot: '', documents: [] });
      const second = refreshFunctionSnapshot({ projectRoot: '', documents: [] });

      expect(first.targets).not.toBe(second.targets);
      expect(first.fileProjections).not.toBe(second.fileProjections);
      expect(first.hydrator.files.size).toBe(0);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('プロジェクトと追加ライブラリを索引化する場合', () => {
    test('追加ライブラリがプロジェクトを含んでいても同じ原文を二重に投影しない', () => {
      const libraryRoot = createSnapshotFixture();
      const projectRoot = path.join(libraryRoot, 'project');
      fs.mkdirSync(projectRoot);
      fs.writeFileSync(path.join(projectRoot, 'sample.zsh'), 'shared() { : }\n');
      fs.writeFileSync(path.join(libraryRoot, 'library.zsh'), 'library() { : }\n');
      const snapshot = refreshFunctionSnapshot({ projectRoot, libraryRoot, documents: [] });

      expect([...snapshot.targets.keys()]).toEqual(['shared', 'library']);
      expect(snapshot.targets.get('shared')).toHaveLength(1);
      expect(snapshot.fileProjections.size).toBe(2);
      expect([...snapshot.fileProjections.keys()][0]).toBe(
        snapshot.hydrator.files.get('sample.zsh'),
      );
    });

    test('ライブラリの開いた文書で解析結果を共有し、設定から除外するとローカルに戻す', () => {
      const projectRoot = createSnapshotFixture();
      const libraryRoot = createSnapshotFixture();
      const document = createShellDocument({
        root: libraryRoot,
        file: 'library.zsh',
        version: 1,
        content: 'library() { : }\n',
      });
      const snapshot = refreshFunctionSnapshot({ projectRoot, libraryRoot, documents: [document] });
      const hydrated = snapshot.libraryHydrator.files.get('library.zsh');

      expect(snapshot.documents.get(document.uri)).toMatchObject({ kind: 'local' });
      expect(snapshot.documents.get(document.uri)?.file).toBe(hydrated);
      expect(snapshot.targets.get('library')).toHaveLength(1);
      expect(
        refreshFunctionSnapshot({
          projectRoot,
          libraryRoot,
          documents: [document],
          previous: snapshot,
        }),
      ).toBe(snapshot);

      const next = refreshFunctionSnapshot({
        projectRoot,
        libraryRoot: '',
        documents: [document],
        previous: snapshot,
      });

      expect(next.targets.has('library')).toBe(false);
      expect(next.documents.get(document.uri)).toMatchObject({
        kind: 'local',
        targets: new Map([['library', expect.any(Array)]]),
      });
      expect(next.documents.get(document.uri)?.file).not.toBe(hydrated);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('呼び出し元だけを編集する場合', () => {
    test('呼び出し側だけの編集では関数情報の投影を再利用する', () => {
      const root = createSnapshotFixture();
      fs.writeFileSync(path.join(root, 'functions.zsh'), 'helper() { : }\n');
      const first = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const next = refreshFunctionSnapshot({
        previous: first,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'caller.zsh', version: 1, content: 'helper x\n' }),
        ],
      });

      expect(next).not.toBe(first);
      expect(next.hydrator.files.has('caller.zsh')).toBe(true);
      expect(next.targets).toBe(first.targets);
      expect(next.fileProjections).toBe(first.fileProjections);
      expect(first.hydrator.files.has('caller.zsh')).toBe(false);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('複数の宣言形式を含む場合', () => {
    test('一般名・入れ子・function形式をASTから関数索引へ変換する', () => {
      const root = createSnapshotFixture();
      const documentation = [
        '# $2?: second',
        '# $1: first',
        '# $@: tail',
        '# $one: option one',
        '# $two?: option two',
      ];
      const declarations = ['greet() { inner() { : } }', 'function alternative', '{ : }', ''];
      const source = [...documentation, ...declarations].join('\n');
      fs.writeFileSync(path.join(root, 'sample.zsh'), source);
      const result = refreshFunctionSnapshot({ projectRoot: root, documents: [] });

      const greetLine = documentation.length;
      const alternativeLine = greetLine + 1;
      expect([...result.targets.keys()]).toEqual(['greet', 'inner', 'alternative']);
      expect(result.targets.get('greet')).toMatchObject([
        {
          name: 'greet',
          location: { displayPath: 'sample.zsh', range: { start: { line: greetLine } } },
        },
      ]);
      expect(result.targets.get('inner')).toMatchObject([
        { name: 'inner', location: { range: { start: { line: greetLine } } } },
      ]);
      expect(result.targets.get('alternative')).toMatchObject([
        { name: 'alternative', location: { range: { start: { line: alternativeLine } } } },
      ]);
      expect(result.targets.get('greet')?.[0].info).toMatchObject({
        args: [
          { kind: 'positional', position: 1, description: 'first', optional: false, code: null },
          { kind: 'positional', position: 2, description: 'second', optional: true, code: null },
          { kind: 'rest', name: '@', description: 'tail', optional: false, code: null },
          { kind: 'named', name: 'two', description: 'option two', optional: true, code: null },
          { kind: 'named', name: 'one', description: 'option one', optional: false, code: null },
        ],
      });
      expect(refreshFunctionSnapshot({ projectRoot: root, documents: [] }).targets).toEqual(
        result.targets,
      );
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('ドキュメントの例示を含む場合', () => {
    test('例示中の引数タグを表示用の引数へ混ぜない', () => {
      const root = createSnapshotFixture();
      const result = refreshFunctionSnapshot({
        projectRoot: root,
        documents: [
          createShellDocument({
            root,
            file: 'new.zsh',
            version: 1,
            content: '# $1: real\n# example:\n#   $2: example\nhelper() { : }\n',
          }),
        ],
      });

      expect(result.targets.get('helper')?.[0].info.args).toEqual([
        { kind: 'positional', position: 1, description: 'real', optional: false, code: null },
      ]);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('開いている文書を更新する場合', () => {
    test('編集したbufferだけを再解析し、変更のないsnapshotと関数索引を再利用する', () => {
      const root = createSnapshotFixture();
      fs.writeFileSync(path.join(root, 'a.zsh'), 'first() { : }\n');
      fs.writeFileSync(path.join(root, 'b.zsh'), 'second() { : }\n');
      const first = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const spy = vi.spyOn(Lexer, 'tokenize');

      expect(refreshFunctionSnapshot({ previous: first, projectRoot: root, documents: [] })).toBe(
        first,
      );
      expect(spy).not.toHaveBeenCalled();
      const changed = refreshFunctionSnapshot({
        previous: first,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'a.zsh', version: 1, content: 'edited() { : }\n' }),
        ],
      });

      expect(spy).toHaveBeenCalledTimes(1);
      expect(changed.hydrator.files.get('b.zsh')).toBe(first.hydrator.files.get('b.zsh'));
      expect([...changed.targets.keys()]).toEqual(['edited', 'second']);
      expect([...first.targets.keys()]).toEqual(['first', 'second']);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('文書とディスクを同期する場合', () => {
    test('保存・close・disk削除と文書の開き直しを反映する', () => {
      const root = createSnapshotFixture();
      const file = path.join(root, 'sample.zsh');
      fs.writeFileSync(file, 'disk() { : }\n');
      const first = refreshFunctionSnapshot({
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'live() { : }\n' }),
        ],
      });
      fs.writeFileSync(file, 'saved() { : }\n');
      const saved = refreshFunctionSnapshot({
        previous: first,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 2, content: 'saved() { : }\n' }),
        ],
      });
      const closed = refreshFunctionSnapshot({ previous: saved, projectRoot: root, documents: [] });

      expect([...closed.targets.keys()]).toEqual(['saved']);
      const reopened = refreshFunctionSnapshot({
        previous: closed,
        projectRoot: root,
        documents: [
          createShellDocument({ root, file: 'sample.zsh', version: 1, content: 'other() { : }\n' }),
        ],
      });

      expect([...reopened.targets.keys()]).toEqual(['other']);
      fs.unlinkSync(file);

      expect(
        refreshFunctionSnapshot({ previous: reopened, projectRoot: root, documents: [] }).targets
          .size,
      ).toBe(0);
      expect([...first.targets.keys()]).toEqual(['live']);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('索引の対象を絞る場合', () => {
    test('workspace外・非file URI・対象外拡張子を追加しない', () => {
      const root = createSnapshotFixture();
      const result = refreshFunctionSnapshot({
        projectRoot: root,
        documents: [
          createShellDocument({
            root: path.dirname(root),
            file: 'outside.zsh',
            version: 1,
            content: 'outside() { : }\n',
          }),
          createShellDocument({
            root,
            file: 'ignored.txt',
            version: 1,
            content: 'ignored() { : }\n',
          }),
          TextDocument.create('untitled:new.zsh', 'shellscript', 1, 'untitled() { : }\n'),
        ],
      });

      expect(result.targets.size).toBe(0);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('文書と索引が解析結果を共有する場合', () => {
    test('文書ASTと関数索引は同じhydrationを参照し、呼び出し編集では索引を再利用する', () => {
      const root = createSnapshotFixture();
      const definition = createShellDocument({
        root,
        file: 'definitions.zsh',
        version: 1,
        content: 'helper() { : }\n',
      });
      const caller = createShellDocument({
        root,
        file: 'caller.zsh',
        version: 1,
        content: 'helper x\n',
      });
      const first = refreshFunctionSnapshot({ projectRoot: root, documents: [definition, caller] });
      const file = first.hydrator.files.get('definitions.zsh');

      expect(first.documents.get(definition.uri)?.file).toBe(file);
      expect(first.documents.get(definition.uri)?.kind).toBe('project');
      expect(file?.fingerprint.kind).toBe('document');

      if (file?.fingerprint.kind === 'document') {
        expect(first.documents.get(definition.uri)?.revision).toBe(file.fingerprint.revision);
      }

      expect(first.targets.get('helper')?.[0].definition).toBe(file?.indexes.definitions[0]);
      const spy = vi.spyOn(Lexer, 'tokenize');
      const next = refreshFunctionSnapshot({
        previous: first,
        projectRoot: root,
        documents: [
          definition,
          createShellDocument({ root, file: 'caller.zsh', version: 2, content: 'helper y\n' }),
        ],
      });

      expect(spy).toHaveBeenCalledTimes(1);
      expect(next.targets).toBe(first.targets);
      expect(next.documents.get(definition.uri)).toBe(first.documents.get(definition.uri));
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('プロジェクト外の文書を開く場合', () => {
    test('workspace外の開いた文書は探索用に保持し、候補へ混ぜず、close時に解放する', () => {
      const root = createSnapshotFixture();
      const external = createShellDocument({
        root: path.dirname(root),
        file: 'external.zsh',
        version: 1,
        content: 'external() { : }\n',
      });
      const first = refreshFunctionSnapshot({ projectRoot: root, documents: [external] });

      expect(first.targets.size).toBe(0);
      expect(first.hydrator.files.size).toBe(0);
      expect(first.documents.get(external.uri)?.kind).toBe('local');
      expect(
        first.documents.get(external.uri)?.file.indexes.definitions[0].syntax.header.names[0].raw,
      ).toBe('external');
      const spy = vi.spyOn(Lexer, 'tokenize');
      const same = refreshFunctionSnapshot({
        previous: first,
        projectRoot: root,
        documents: [external],
      });

      expect(same).toBe(first);
      expect(spy).not.toHaveBeenCalled();
      const closed = refreshFunctionSnapshot({ previous: same, projectRoot: root, documents: [] });

      expect(closed.documents.size).toBe(0);
      expect(first.documents.size).toBe(1);
    });
  });
});
