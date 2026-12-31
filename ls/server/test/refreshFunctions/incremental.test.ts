import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';

const disk = projectFiles('z-incremental-');

describe('refreshFunctionSnapshot', () => {
  describe('開いた文書だけを編集する場合', () => {
    test('buffer編集ではディスク走査も無関係なstatも実行しない', () => {
      const root = disk.create();
      fs.writeFileSync(path.join(root, 'a.zsh'), 'first() { : }\n');
      fs.writeFileSync(path.join(root, 'b.zsh'), 'second() { : }\n');
      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [] });
      const stat = vi.spyOn(fs, 'statSync');
      const read = vi.spyOn(fs, 'readdirSync');
      const changed = refreshFunctionSnapshot({
        projectRoot: root,
        previous,
        changedPaths: [],
        documents: [
          TextDocument.create(
            pathToFileURL(path.join(root, 'a.zsh')).href,
            'shellscript',
            1,
            'edited() { : }\n',
          ),
        ],
      });

      expect(stat).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
      expect(changed.hydrator.files.get('b.zsh')).toBe(previous.hydrator.files.get('b.zsh'));
      expect([...changed.targets.keys()]).toEqual(['edited', 'second']);
      const unchanged = previous.targets.get('second')?.[0];

      expect(unchanged).toBeDefined();
      expect(changed.targets.get('second')?.[0]).toBe(unchanged);
    });
  });
});

describe('refreshFunctionSnapshot', () => {
  describe('ディスクに存在しない文書を扱う場合', () => {
    test('buffer-only関数の保存で同名候補の順序が変わったら投影も更新する', () => {
      const root = disk.create();
      fs.writeFileSync(path.join(root, 'z.zsh'), '# $1: disk\nhelper() { : }\n');
      const opened = TextDocument.create(
        pathToFileURL(path.join(root, 'a.zsh')).href,
        'shellscript',
        1,
        '# $2: live\nhelper() { : }\n',
      );
      const previous = refreshFunctionSnapshot({ projectRoot: root, documents: [opened] });

      expect(previous.targets.get('helper')).toMatchObject([
        { location: { displayPath: 'z.zsh' } },
        { location: { displayPath: 'a.zsh' } },
      ]);
      fs.writeFileSync(path.join(root, 'a.zsh'), opened.getText());
      const next = refreshFunctionSnapshot({
        projectRoot: root,
        documents: [opened],
        previous,
        changedPaths: ['a.zsh'],
      });

      expect(next.targets.get('helper')).toMatchObject([
        { location: { displayPath: 'a.zsh' } },
        { location: { displayPath: 'z.zsh' } },
      ]);
      expect(next.hydrator.files.get('a.zsh')).toBe(previous.hydrator.files.get('a.zsh'));
      expect(next.targets.get('helper')?.[0]).toBe(previous.targets.get('helper')?.[1]);
      expect(next.targets.get('helper')?.[1]).toBe(previous.targets.get('helper')?.[0]);
      const fresh = refreshFunctionSnapshot({ projectRoot: root, documents: [opened] });

      expect(next.targets).toEqual(fresh.targets);
    });
  });
});
describe('refreshFunctionSnapshot', () => {
  describe('呼び出し元だけを編集する場合', () => {
    test('呼び出し側だけの編集では関数情報の投影を再利用する', () => {
      const root = disk.create();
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
  describe('文書とディスクを同期する場合', () => {
    test('保存・close・disk削除と文書の開き直しを反映する', () => {
      const root = disk.create();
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
      const root = disk.create();
      const result = refreshFunctionSnapshot({
        projectRoot: root,
        documents: [
          createShellDocument({
            root: path.dirname(root),
            file: 'outside.zsh',
            version: 1,
            content: 'outside() { : }\n',
          }),
          createShellDocument({ root, file: 'ignored.txt', content: 'ignored() { : }\n' }),
          TextDocument.create('untitled:new.zsh', 'shellscript', 1, 'untitled() { : }\n'),
        ],
      });

      expect(result.targets.size).toBe(0);
    });
  });
});
