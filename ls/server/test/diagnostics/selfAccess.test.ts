import { describe, expect, test } from 'vitest';
import { SelfFixture } from './selfFixture';

const { counter, counterMemberCalls, fixture } = SelfFixture;

describe('analyzeCalls', () => {
  describe('コード引数内でselfを解決する場合', () => {
    test('動的なインスタンス参照やメンバー名はselfの静的診断を保留する', ignoreDynamicMember);
    test('制御コメントでselfの未定義メンバー診断を抑制する', honorIgnoreDirective);
    test('コード引数で宣言したselfを外側のメソッドへ結び付けない', ignoreEmbeddedBinding);
    test('匿名関数内のtypesetで宣言したselfを外側のクラスへ結び付けない', ignoreTypesetBinding);
  });
  describe('selfの更新契約を診断する場合', () => {
    test('読み取り専用selfからの更新とwriteメソッドを報告する', reportReadonlyUpdates);
    test('readメソッドのselfをwriteが必要な関数へ渡すと報告する', checkReceiverArgument);
  });
});

function ignoreDynamicMember() {
  const scenario = fixture(
    counter.replace(
      '"$self.increment"',
      `"$self.$member"\n    "$other.increment"\n    prefix$self.increment\n    "\${self:-other}.increment"`,
    ),
  );

  expect([...scenario.analysis.classTargets.values()].flat()).toHaveLength(2);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

function honorIgnoreDirective() {
  const scenario = fixture(
    counter.replace('"$self.increment"', '"$self.typo" # zls: ignore undefined-command'),
  );

  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

function ignoreEmbeddedBinding() {
  const scenario = fixture(
    counter.replace('"$self.increment"', 'run_code \'local self=other; "$self.typo"\''),
  );

  expect(scenario.report.codePrograms).toHaveLength(1);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

function ignoreTypesetBinding() {
  const scenario = fixture(
    counter.replace(
      '"$self.increment"',
      '() {\n      typeset self=other\n      "$self.typo"\n    }\n    "$self.increment"',
    ),
  );

  expect([...scenario.analysis.classTargets.values()].flat()).toHaveLength(counterMemberCalls);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

function reportReadonlyUpdates() {
  const source = counter.replace(
    '  z.cls.drew',
    [
      '  # $self [Counter<read>]: 読み取るインスタンス',
      '  z.cls.method bad',
      '    $self.count.set 2',
      '    $self.increment',
      '  z.cls.method.defined',
      '  # $self [Counter<read>]: 読み取るインスタンス',
      "  z.cls.method using_read '$self.count.get'",
      '  z.cls.drew',
    ].join('\n'),
  );
  const scenario = fixture(source);

  expect(scenario.report.items.filter((item) => item.code === 'class-readonly-write')).toHaveLength(
    2,
  );
  expect(
    scenario.report.source.file.indexes.classes.definitions[0]?.members.methods.map(
      ({ name, access }) => [name, access],
    ),
  ).toContainEqual(['using_read', 'read']);
}

function checkReceiverArgument() {
  const source = [
    '# $1 [Counter<write>]: 更新するインスタンス',
    'update() { $1.count.set 1; }',
    counter.replace(
      '  z.cls.drew',
      '  # $self [Counter<read>]: 読み取るインスタンス\n  z.cls.method bad\n    update "$self"\n  z.cls.method.defined\n  z.cls.drew',
    ),
  ].join('\n');
  const scenario = fixture(source);
  expect(scenario.report.items.filter((item) => item.code === 'class-argument-type')).toHaveLength(
    1,
  );
}
