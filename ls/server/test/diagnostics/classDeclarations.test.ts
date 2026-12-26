import { describe, expect, test } from 'vitest';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { sameClassFiles } from '../../src/diagnostics/sameClassFiles';
import { hydrateFixture } from '../support/hydrateFixture';
import { ClassFixture } from './classFixture';

const { counterClass, fixture } = ClassFixture;

describe('validateTextDocument', () => {
  describe('クラスの宣言元を照合する場合', () => {
    test('未公開と破棄済みのクラスからは解決先を取得しない', ignoreUnpublishedClass);
    test('同じASTのクラス宣言を再利用できると判定する', reuseClassNodes);
    test('メソッド名を編集したASTは以前のクラス宣言を使わない', invalidateEditedMethod);
    test('クラス宣言のないファイルを追加してもクラス索引を再利用できる', ignoreUnrelatedFile);
    test('別ファイルのメソッドと属性の宣言を呼び出し先として返す', resolveExternalMembers);
  });
});

function ignoreUnpublishedClass() {
  for (const ending of ['', '  z.cls.abort\n']) {
    const scenario = fixture(
      'z.cls.new Open object\n$object.count.get\n',
      'z.cls.draw Open\n  z.cls.attr count default=0\n' + ending,
    );
    const report = scenario.diagnostics.files.get(scenario.document.uri);

    if (!report) {
      throw new Error('Expected caller diagnostics');
    }

    const analysis = analyzeCalls({
      project: { files: scenario.snapshot.hydrator.files, targets: scenario.snapshot.targets },
      source: {
        file: report.source.file,
        calls: report.source.facts.calls,
        context: scenario.diagnostics.context,
      },
    });

    expect(analysis.classTargets.size).toBe(0);
  }
}

function reuseClassNodes() {
  const file = hydrateFixture({ file: 'x', content: counterClass });

  expect(sameClassFiles([file.indexes.classes], [file.indexes.classes])).toBe(true);
}

function invalidateEditedMethod() {
  const file = hydrateFixture({ file: 'x', content: counterClass });
  const edited = hydrateFixture({
    file: 'x',
    content: counterClass.replace('increment', 'reset'),
  });

  expect(sameClassFiles([file.indexes.classes], [edited.indexes.classes])).toBe(false);
}

function ignoreUnrelatedFile() {
  const file = hydrateFixture({ file: 'x', content: 'print one\n' });

  expect(sameClassFiles([file.indexes.classes], [])).toBe(true);
}

function resolveExternalMembers() {
  const scenario = fixture(
    'z.cls.new Counter object\n$object.increment\n$object.count.set 1\n',
    counterClass,
  );
  const report = scenario.diagnostics.files.get(scenario.document.uri);

  if (!report) {
    throw new Error('Expected caller diagnostics');
  }

  const analysis = analyzeCalls({
    project: { files: scenario.snapshot.hydrator.files, targets: scenario.snapshot.targets },
    source: {
      file: report.source.file,
      calls: report.source.facts.calls,
      context: scenario.diagnostics.context,
    },
  });
  const targets = [...analysis.classTargets.values()].flat();

  const definition =
    scenario.snapshot.hydrator.files.get('definition.zsh')?.indexes.classes.definitions[0];

  if (!definition) {
    throw new Error('Expected class definition');
  }

  const instance = report.source.file.indexes.classes.instances[0];

  expect(targets).toHaveLength(2);
  expect(targets[0].definition).toBe(definition);
  expect(targets[0].instance).toBe(instance);
  expect(targets[0].member).toBe(definition.members.methods[0]);
  expect(targets[1].definition).toBe(definition);
  expect(targets[1].instance).toBe(instance);
  expect(targets[1].member).toBe(definition.members.attributes[0]);
}
