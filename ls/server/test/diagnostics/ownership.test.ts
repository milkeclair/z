import { describe, expect, test } from 'vitest';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { ClassFixture } from './classFixture';
import { diagnosticPosition } from './diagnosticPosition';

const { counterClass, fixture, ownershipApi } = ClassFixture;

describe('validateTextDocument', () => {
  describe('所有権の移動と更新契約を診断する場合', () => {
    test('移動先を同じクラスに結び付け、古い参照の呼び出しを報告する', trackSuccessiveMoves);
    test('deleteの引数にある等号付き文字列を移動元変数名として扱わない', ignoreLiteralDelete);
    test('条件付きの移動や代入先の状態が不明な移動を確定しない', checkConditionalDestination);
    test('呼び出し元に依存せずreadの属性とメソッドを検査する', verifyReadAccess);
  });
});

function trackSuccessiveMoves() {
  const scenario = fixture(
    [
      'typeset counter saved final',
      'z.cls.new Counter counter',
      'z.cls.owner.move from=counter to=saved',
      '$counter.increment',
      '$saved.count.get',
      'z.cls.owner.move from=saved to=final || return 1',
      '$saved.increment',
      '$final.count.set 3',
      '$final.missing',
      'z.cls.delete counter',
      '',
    ].join('\n'),
    ownershipApi + counterClass,
  );

  expect(scenario.items.map(diagnosticPosition)).toEqual([
    { code: 'class-reference-moved', line: 3 },
    { code: 'class-reference-moved', line: 6 },
    { code: 'undefined-command', line: 8 },
    { code: 'class-reference-moved', line: 9 },
  ]);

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
  expect([...analysis.classTargets.values()].flat().map((target) => target.operation)).toEqual([
    'get',
    'set',
  ]);
}

function ignoreLiteralDelete() {
  const source = [
    'typeset counter saved',
    'z.cls.new Counter counter',
    'z.cls.owner.move from=counter to=saved',
    "z.cls.delete '=counter'",
    '$counter.increment',
    '',
  ].join('\n');

  const scenario = fixture(source, ownershipApi + counterClass);

  expect(scenario.items).toMatchObject([
    { code: 'class-reference-moved', range: { start: { line: 4 } } },
  ]);
}

function checkConditionalDestination() {
  const scenario = fixture(
    [
      'typeset counter',
      'z.cls.new Counter counter',
      'if false; then',
      '  typeset saved',
      '  z.cls.owner.move from=counter to=saved',
      'fi',
      'z.cls.owner.move from=counter to=undeclared',
      '$counter.increment',
      '',
    ].join('\n'),
    ownershipApi + counterClass,
  );
  expect(scenario.items).toEqual([]);
}

function verifyReadAccess() {
  const members = counterClass.replace(
    '  z.cls.drew',
    "  # $self [Counter<read>]: 参照\n  z.cls.method value '$self.count.get'\n  z.cls.drew",
  );
  const scenario = fixture(
    [
      '# $1 [Counter<read>]: 読み取り対象のインスタンス',
      'read_count() {',
      '  local -r ref=$1',
      '  $ref.count.get',
      '  $ref.value',
      '  $ref.count.set 8',
      '  $1.increment',
      '  $ref.missing',
      '}',
      '# $1 [Counter<write>]: 更新対象',
      'update_count() { $1.count.set 9; }',
      'typeset counter',
      'z.cls.new Counter counter',
      'read_count "$counter"',
      '',
    ].join('\n'),
    ownershipApi + members,
  );
  expect(scenario.items.map(diagnosticPosition)).toEqual([
    { code: 'class-readonly-write', line: 5 },
    { code: 'class-readonly-write', line: 6 },
    { code: 'undefined-command', line: 7 },
  ]);
}
