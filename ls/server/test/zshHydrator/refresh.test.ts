import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { directivesOf } from '../../src/zshHydrator/directivesOf';
import { refreshZshHydrator } from '../../src/zshHydrator/hydrator';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';

const disk = projectFiles('z-hydrator-test-');

describe('refreshZshHydrator', () => {
  describe('ルートを参照できない場合', () => {
    test('project未選択の空状態でも解釈設定を次のrefreshへ引き継ぐ', () => {
      const root = disk.create();
      fs.writeFileSync(path.join(root, 'sample.zsh'), 'helper() { : } # custom: ignore\n');
      const empty = refreshZshHydrator({
        projectRoot: '',
        documents: [],
        options: { directiveNamespaces: ['custom'] },
      });

      expect(empty.options.directiveNamespaces).toEqual(['custom']);
      const next = refreshZshHydrator({ previous: empty, projectRoot: root, documents: [] });

      expect(
        next.files.get('sample.zsh')?.analysis.ast.comments.flatMap(directivesOf),
      ).toHaveLength(1);
    });

    test('存在しないprojectルートでも開いている文書を解析する', () => {
      const root = path.join(disk.create(), 'missing');
      const document = createShellDocument({
        root,
        file: 'unsaved.zsh',
        content: 'helper() { : }\n',
      });

      const result = refreshZshHydrator({ projectRoot: root, documents: [document] });

      expect([...result.files.keys()]).toEqual(['unsaved.zsh']);
      expect(result.diskPaths.size).toBe(0);
      expect(result.files.get('unsaved.zsh')?.sourceFile).toBe(path.join(root, 'unsaved.zsh'));
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('ディスク上の変更を判定する場合', () => {
    test('同じsizeとmtimeに戻したdiskの編集も再解析する', () => {
      const root = disk.create();
      const file = path.join(root, 'sample.zsh');
      fs.writeFileSync(file, 'first() { : }\n');
      const originalTimestamp = 1700000000;
      fs.utimesSync(file, originalTimestamp, originalTimestamp);
      const first = refreshZshHydrator({ projectRoot: root, documents: [] });
      const stat = fs.statSync(file);
      fs.writeFileSync(file, 'other() { : }\n');
      fs.utimesSync(file, stat.atime, stat.mtime);

      expect(fs.statSync(file).mtimeMs).toBe(stat.mtimeMs);
      expect(fs.statSync(file).size).toBe(stat.size);
      const next = refreshZshHydrator({ previous: first, projectRoot: root, documents: [] });

      expect(
        next.files.get('sample.zsh')?.indexes.definitions[0]?.syntax.header.names[0]?.raw,
      ).toBe('other');
      expect(next.files.get('sample.zsh')).not.toBe(first.files.get('sample.zsh'));
    });

    test('変更のないdiskファイルのASTを再利用し、削除ファイルを除去する', () => {
      const root = disk.create();
      fs.writeFileSync(path.join(root, 'sample.zsh'), '# $1: disk\nhelper() { : }\n');
      const first = refreshZshHydrator({ projectRoot: root, documents: [] });
      const again = refreshZshHydrator({ previous: first, projectRoot: root, documents: [] });

      expect(again.files.get('sample.zsh')).toBe(first.files.get('sample.zsh'));
      fs.unlinkSync(path.join(root, 'sample.zsh'));
      const removed = refreshZshHydrator({ previous: again, projectRoot: root, documents: [] });

      expect(removed.files.size).toBe(0);
      expect(first.files.size).toBe(1);
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('解釈設定を変更する場合', () => {
    test('解釈設定の変更でdiskとbufferの付加情報を再生成する', () => {
      const root = disk.create();
      const content = 'helper() { : } # custom: ignore\n';
      fs.writeFileSync(path.join(root, 'disk.zsh'), content);
      const opened = createShellDocument({ root, file: 'buffer.zsh', version: 1, content });
      const first = refreshZshHydrator({
        previous: refreshZshHydrator({ projectRoot: root, documents: [] }),
        projectRoot: root,
        documents: [opened],
      });
      const next = refreshZshHydrator({
        previous: first,
        projectRoot: root,
        documents: [opened],
        options: { directiveNamespaces: ['custom'] },
      });

      for (const name of ['disk.zsh', 'buffer.zsh']) {
        const entry = next.files.get(name);

        if (!entry) {
          throw new Error('entry required');
        }

        expect(entry).not.toBe(first.files.get(name));
        expect(entry.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      }
    });
  });
});

describe('refreshZshHydrator', () => {
  describe('設定変更後に再解析する場合', () => {
    test('解釈設定を変更しても保存済みファイルより開いたbufferを優先する', () => {
      const root = disk.create();
      const file = 'sample.zsh';
      fs.writeFileSync(path.join(root, file), 'disk() { : }\n');
      const opened = createShellDocument({
        root,
        file,
        version: 1,
        content: 'buffer() { : } # custom: ignore\n',
      });
      const previous = refreshZshHydrator({ projectRoot: root, documents: [opened] });

      const next = refreshZshHydrator({
        previous,
        projectRoot: root,
        documents: [opened],
        options: { directiveNamespaces: ['custom'] },
        changedPaths: [],
      });
      const entry = next.files.get(file);

      expect(entry?.indexes.definitions[0]?.syntax.header.names[0]?.raw).toBe('buffer');
      expect(entry?.analysis.ast.comments.flatMap(directivesOf)).toHaveLength(1);
      expect(entry?.fingerprint.kind).toBe('document');
    });
  });
});
