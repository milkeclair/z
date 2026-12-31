import { describe, expect, test } from 'vitest';
import { analyzeFixture } from '../support/analyzeFixture';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';

const disk = projectFiles('z-functionInfo-');

describe('refreshFunctionSnapshot', () => {
  describe('ドキュメントの例示を含む場合', () => {
    test('例示中の引数タグを表示用の引数へ混ぜない', () => {
      const root = disk.create();
      const result = analyzeFixture({
        projectRoot: root,
        documents: [
          createShellDocument({
            root,
            file: 'new.zsh',
            content: '# $1: real\n# example:\n#   $2: example\nhelper() { : }\n',
          }),
        ],
      });

      expect(result.snapshot.targets.get('helper')?.[0].info.args).toEqual([
        { kind: 'positional', position: 1, description: 'real', optional: false, code: null },
      ]);
    });
  });
});

describe('projectFunctions', () => {
  describe('関数の説明と宣言位置を編集する場合', () => {
    test('変更した関数の説明・引数・位置だけを更新し、未変更の関数情報を共有する', () => {
      const originalDocs = ['# Old description', '# $1: old argument'];
      const editedDocs = ['', '# New description', '# $2?: next argument'];
      const definition = 'helper() { : }';
      const root = disk.create({
        'a.zsh': [...originalDocs, definition, ''].join('\n'),
        'b.zsh': '# Stable description\n# $1: stable argument\nstable() { : }\n',
      });

      const previous = analyzeFixture({ projectRoot: root, documents: [] });
      const opened = createShellDocument({
        root,
        file: 'a.zsh',
        content: [...editedDocs, definition, ''].join('\n'),
      });
      const next = analyzeFixture({
        projectRoot: root,
        previous,
        documents: [opened],
        changedPaths: [],
      });

      next.expectFresh();

      expect(next.snapshot.targets.get('helper')?.[0].info).toMatchObject({
        args: [{ kind: 'positional', position: 2, description: 'next argument', optional: true }],
        documentation: { description: 'New description' },
      });
      expect(next.snapshot.targets.get('helper')?.[0].nameNode.range.start.line).toBe(
        editedDocs.length,
      );
      expect(next.snapshot.targets.get('helper')?.[0].definition).not.toBe(
        previous.snapshot.targets.get('helper')?.[0].definition,
      );
      expect(next.snapshot.targets.get('stable')?.[0].info.args).toBe(
        previous.snapshot.targets.get('stable')?.[0].info.args,
      );
      expect(next.snapshot.targets.get('stable')?.[0].info.documentation).toBe(
        previous.snapshot.targets.get('stable')?.[0].info.documentation,
      );
      expect(next.snapshot.targets.get('stable')?.[0]).toBe(
        previous.snapshot.targets.get('stable')?.[0],
      );
      expect(previous.snapshot.targets.get('helper')?.[0].nameNode.range.start.line).toBe(
        originalDocs.length,
      );
      expect(previous.snapshot.targets.get('helper')?.[0].info).toMatchObject({
        documentation: { description: 'Old description' },
      });
      const fresh = analyzeFixture({ projectRoot: root, documents: [opened] });

      expect(next.snapshot.targets).toEqual(fresh.snapshot.targets);
    });
  });
});
