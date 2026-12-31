import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { documentationOf } from '../../src/zshHydrator/documentationOf';
import { analyzeFixture } from '../support/analyzeFixture';
import { projectFiles } from '../support/projectFiles';
import { createShellDocument } from '../support/shellDocument';

const disk = projectFiles('z-target-');

describe('refreshFunctionSnapshot', () => {
  describe('複数の宣言形式を含む場合', () => {
    test('一般名・入れ子・function形式をASTから関数索引へ変換する', () => {
      const root = disk.create();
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
      const result = analyzeFixture({ projectRoot: root, documents: [] });

      const greetLine = documentation.length;
      const alternativeLine = greetLine + 1;
      expect([...result.snapshot.targets.keys()]).toEqual(['greet', 'inner', 'alternative']);
      expect(result.snapshot.targets.get('greet')).toMatchObject([
        {
          name: 'greet',
          location: { displayPath: 'sample.zsh', range: { start: { line: greetLine } } },
        },
      ]);
      expect(result.snapshot.targets.get('inner')).toMatchObject([
        { name: 'inner', location: { range: { start: { line: greetLine } } } },
      ]);
      expect(result.snapshot.targets.get('alternative')).toMatchObject([
        { name: 'alternative', location: { range: { start: { line: alternativeLine } } } },
      ]);
      expect(result.snapshot.targets.get('greet')?.[0].info).toMatchObject({
        args: [
          { kind: 'positional', position: 1, description: 'first', optional: false, code: null },
          { kind: 'positional', position: 2, description: 'second', optional: true, code: null },
          { kind: 'rest', name: '@', description: 'tail', optional: false, code: null },
          { kind: 'named', name: 'two', description: 'option two', optional: true, code: null },
          { kind: 'named', name: 'one', description: 'option one', optional: false, code: null },
        ],
      });
      expect(analyzeFixture({ projectRoot: root, documents: [] }).snapshot.targets).toEqual(
        result.snapshot.targets,
      );
    });
  });
});

describe('projectFunctions', () => {
  describe('同名の定義が別ファイルにある場合', () => {
    test('同名候補を持つファイルを編集しても、別ファイルの候補と以前の配列を変更しない', () => {
      const root = disk.create({
        'a.zsh': 'helper() { : }\n',
        'b.zsh': '# $1: second\nhelper() { : }\n',
      });
      const previous = analyzeFixture({ projectRoot: root, documents: [] });
      const candidates = previous.snapshot.targets.get('helper');

      expect(candidates?.length).toBe(2);
      const next = analyzeFixture({
        projectRoot: root,
        previous,
        changedPaths: [],
        documents: [
          createShellDocument({ root, file: 'a.zsh', version: 1, content: 'renamed() { : }\n' }),
        ],
      });

      next.expectFresh();

      expect(next.snapshot.targets.get('helper')).toHaveLength(1);
      expect(next.snapshot.targets.get('helper')?.[0]).toBe(candidates?.[1]);
      expect(previous.snapshot.targets.get('helper')).toBe(candidates);
      expect(candidates).toMatchObject([
        { location: { displayPath: 'a.zsh' } },
        { location: { displayPath: 'b.zsh' } },
      ]);
      expect([...next.snapshot.targets.keys()]).toEqual(['renamed', 'helper']);
    });
  });
});

describe('projectFunctions', () => {
  describe('一つの定義に複数名がある場合', () => {
    test('複数名を持つ定義を一度だけ変換し、他ファイルの編集で共有する', () => {
      const root = disk.create({
        'a.zsh': '# $1: shared argument\nfunction -T first second () { : }\n',
        'b.zsh': 'other() { : }\n',
      });
      const previous = analyzeFixture({ projectRoot: root, documents: [] });

      expect([...previous.snapshot.targets.keys()]).toEqual(['first', 'second', 'other']);
      expect(previous.snapshot.targets.get('first')?.[0].info).toBe(
        previous.snapshot.targets.get('second')?.[0].info,
      );
      expect(previous.snapshot.targets.get('first')?.[0].info.args).toBe(
        previous.snapshot.targets.get('second')?.[0].info.args,
      );
      expect(previous.snapshot.targets.get('first')?.[0].info.args).toHaveLength(1);
      const first = previous.snapshot.targets.get('first')?.[0];

      expect(first).toBeDefined();

      if (!first) {
        throw new Error('first definition is required');
      }

      expect(first.info.args[0]).toBe(documentationOf(first.definition)?.parameters[0].parameter);
      expect(previous.snapshot.targets.get('first')?.[0].definition).toBe(
        previous.snapshot.targets.get('second')?.[0].definition,
      );
      const next = analyzeFixture({
        projectRoot: root,
        previous,
        changedPaths: [],
        documents: [
          createShellDocument({ root, file: 'b.zsh', version: 1, content: 'edited() { : }\n' }),
        ],
      });

      next.expectFresh();

      expect(next.snapshot.targets.get('first')?.[0]).toBe(
        previous.snapshot.targets.get('first')?.[0],
      );
      expect(next.snapshot.targets.get('second')?.[0]).toBe(
        previous.snapshot.targets.get('second')?.[0],
      );
      expect([...next.snapshot.targets.keys()]).toEqual(['first', 'second', 'edited']);
    });
  });
});
