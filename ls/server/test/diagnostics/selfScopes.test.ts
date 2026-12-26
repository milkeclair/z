import { describe, expect, test } from 'vitest';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { SelfFixture } from './selfFixture';

const { counter, counterMemberCalls, fixture } = SelfFixture;

describe('analyzeCalls', () => {
  describe('メソッドのself参照を解決する場合', () => {
    test('入れ子の通常の関数で宣言したselfを外側のクラスへ結び付けない', ignoreLocalReceiver);
    test('通常の関数で未宣言のselfを外側のクラスへ結び付けない', ignoreNestedFunction);
    test(
      '匿名関数で新しいselfを宣言したスコープへ外側の所属を持ち込まない',
      ignoreAnonymousBinding,
    );
    test('通常の関数内で定義したクラスのメソッドへselfを結び付ける', resolveLocalClass);
    test('別のクラスに同名メソッドがあっても実際の所有クラスだけを使う', selectDeclaringClass);
  });
});

function ignoreLocalReceiver() {
  const scenario = fixture(
    counter.replace(
      '"$self.increment"',
      'helper() {\n      local self=other\n      "$self.typo"\n    }\n    "$self.increment"',
    ),
  );

  expect([...scenario.analysis.classTargets.values()].flat()).toHaveLength(counterMemberCalls);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

function ignoreNestedFunction() {
  const scenario = fixture(
    counter.replace('"$self.increment"', 'helper() { "$self.typo" }\n    "$self.increment"'),
  );

  expect([...scenario.analysis.classTargets.values()].flat()).toHaveLength(counterMemberCalls);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

function ignoreAnonymousBinding() {
  const scenario = fixture(
    counter.replace(
      '"$self.increment"',
      '() {\n      local self=other\n      "$self.typo"\n    }\n    "$self.increment"',
    ),
  );

  expect(
    findAll(scenario.report.source.file.analysis.ast, 'simpleCommand').some(
      (command) =>
        command.semantic.role === 'declaration' &&
        command.semantic.declaration.kind === 'local' &&
        command.semantic.declaration.assignments.some(
          (assignment) => assignment.target.name.value === 'self',
        ),
    ),
  ).toBe(true);
  expect([...scenario.analysis.classTargets.values()].flat()).toHaveLength(counterMemberCalls);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

function resolveLocalClass() {
  const scenario = fixture(
    [
      'load() {',
      '  z.cls.draw LocalCounter',
      '    z.cls.attr count default=0',
      '    z.cls.method value',
      '      "$self.count.get"',
      '    z.cls.method.defined',
      '    z.cls.drew',
      '}',
      '',
    ].join('\n'),
  );
  const target = [...scenario.analysis.classTargets.values()].flat()[0];
  const definition = scenario.report.source.file.indexes.classes.definitions[0];
  const owner = scenario.report.source.file.indexes.definitions.find((fn) =>
    fn.syntax.header.names.some((word) => word.raw === 'load'),
  );

  expect(target.definition).toBe(definition);
  expect(definition.source.scope).toBe(owner);
  expect(target.member).toBe(definition.members.attributes[0]);
}

function selectDeclaringClass() {
  const scenario = fixture(
    counter +
      [
        'z.cls.draw Other',
        '  z.cls.attr label default=other',
        '  z.cls.method twice',
        '    "$self.label.get"',
        '    "$self.count.get"',
        '  z.cls.method.defined',
        '  z.cls.drew',
        '',
      ].join('\n'),
  );
  const targets = [...scenario.analysis.classTargets.values()].flat();
  const other = scenario.report.source.file.indexes.classes.definitions[1];

  expect(targets[3].definition).toBe(other);
  expect(targets[3].member).toBe(other.members.attributes[0]);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toMatchObject([
    { message: '$self.count.get is not defined in class Other.' },
  ]);
}
