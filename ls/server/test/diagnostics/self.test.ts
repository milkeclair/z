import { describe, expect, test } from 'vitest';
import { SelfFixture } from './selfFixture';

const { counter, counterMemberCalls, fixture } = SelfFixture;

describe('analyzeCalls', () => {
  describe('メソッドのself参照を解決する場合', () => {
    test('所有メソッドのクラスからメソッドと属性を実際の宣言へ解決する', resolveReceiverMembers);
    test('既知のselfのメンバーのタイプミスを元の位置へ診断する', reportUnknownMember);
    test(`無引用の$selfと波括弧付きの\${self}からクラスを解決する`, resolveUnquotedReceiver);
    test('selfという属性名をインスタンス参照のselfと区別する', distinguishSelfAttribute);
    test('メソッド外のself参照をクラスへ結び付けない', ignoreOutsideMethod);
  });
});

function resolveReceiverMembers() {
  const scenario = fixture();
  const targets = [...scenario.analysis.classTargets.values()].flat();
  const definition = scenario.report.source.file.indexes.classes.definitions[0];

  expect(targets.map((target) => target.operation)).toEqual(['get', 'set', 'method']);
  expect(targets.map((target) => target.member.name)).toEqual(['count', 'count', 'increment']);
  expect(targets.every((target) => target.definition === definition)).toBe(true);
  expect(targets.every((target) => target.instance === null)).toBe(true);
  expect(targets[0].member).toBe(definition.members.attributes[0]);
  expect(targets[2].member).toBe(definition.members.methods[0]);
}

function reportUnknownMember() {
  const scenario = fixture(counter.replace('"$self.increment"', '"$self.typo"'));
  const items = scenario.report.items.filter((item) => item.code === 'undefined-command');
  const offset = scenario.document.getText().indexOf('"$self.typo"');

  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    message: '$self.typo is not defined in class Counter.',
    range: { start: scenario.document.positionAt(offset) },
  });
}

function resolveUnquotedReceiver() {
  const scenario = fixture(
    counter.replace(
      '"$self.increment"',
      `$self.increment\n    \${self}.count.get\n    "\${self}.count.set" 2`,
    ),
  );
  const targets = [...scenario.analysis.classTargets.values()].flat();

  expect(targets.map((target) => target.operation)).toEqual(['get', 'set', 'method', 'get', 'set']);
  expect(
    targets.every(
      (target) => target.definition === scenario.report.source.file.indexes.classes.definitions[0],
    ),
  ).toBe(true);
}

function distinguishSelfAttribute() {
  const scenario = fixture(counter.replace('"$self.increment"', '"$self.self.get"'));
  const targets = [...scenario.analysis.classTargets.values()].flat();
  const definition = scenario.report.source.file.indexes.classes.definitions[0];

  expect(targets[2].operation).toBe('get');
  expect(targets[2].member).toBe(definition.members.attributes[1]);
  expect(targets[2].member.name).toBe('self');
  expect(targets[2].instance).toBeNull();
}

function ignoreOutsideMethod() {
  const scenario = fixture(counter + '"$self.typo"\n');
  const targets = [...scenario.analysis.classTargets.keys()];

  expect(targets).toHaveLength(counterMemberCalls);
  expect(targets.some((command) => command.syntax.commandName?.word.raw === '"$self.typo"')).toBe(
    false,
  );
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}
