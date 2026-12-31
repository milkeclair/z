import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  vi.restoreAllMocks();
  temporaryDirectories.cleanup();
});

describe('refreshFunctionSnapshot', () => {
  describe('開いた文書だけを編集する場合', () => {
    test('buffer編集ではディスク走査も無関係なstatも実行しない', () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z-incremental-'));
      temporaryDirectories.track(root);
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
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z-incremental-order-'));
      temporaryDirectories.track(root);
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
