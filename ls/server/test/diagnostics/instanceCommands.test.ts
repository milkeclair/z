import { describe, expect, test } from 'vitest';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { callDiagnostics as semantic } from '../support/callDiagnostics';
import { ClassFixture } from './classFixture';

const { counterClass, fixture } = ClassFixture;

describe('validateTextDocument', () => {
  describe('クラスの宣言元を照合する場合', () => {
    test('変数展開のないメソッド呼び出しを未定義コマンドとして報告する', checkLiteralCommand);
    test('同名の通常関数が宣言されていれば通常の関数として解決する', resolveOrdinaryFunction);
    test('インスタンスIDを展開してメソッドと属性を解決する', resolveExpandedInstance);
    test('初期化前の参照と別関数の同名変数をインスタンスへ結び付けない', ignoreUnboundVariables);
  });
});

function checkLiteralCommand() {
  const scenario = fixture(
    [
      'typeset counter',
      'z.cls.new Counter counter',
      '$counter.increment',
      'counter.increment',
      '',
    ].join('\n'),
    counterClass,
  );

  expect(semantic(scenario.items)).toMatchObject([
    {
      code: 'undefined-command',
      message: 'counter.increment is not defined in the project or shell environment.',
      range: { start: { line: 3, character: 0 } },
    },
  ]);
}

function resolveOrdinaryFunction() {
  const scenario = fixture(
    ['typeset counter', 'z.cls.new Counter counter', 'counter.increment', ''].join('\n'),
    counterClass + 'counter.increment() { :; }\n',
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
  const command = report.source.facts.calls.find(
    (call) => call.syntax.commandName?.word.raw === 'counter.increment',
  );

  if (!command) {
    throw new Error('Expected dotted command');
  }

  expect(semantic(scenario.items)).toEqual([]);
  expect(analysis.targets.has(command)).toBe(true);
  expect(analysis.classTargets.has(command)).toBe(false);
}

function resolveExpandedInstance() {
  const scenario = fixture(
    [
      'z.cls.new Counter counter && $counter.increment',
      '"$counter.increment"',
      `\${counter}.count.get`,
      '"$counter.count.set" 3',
      '$counter.missing',
      '$unknown.missing',
      `\${counter:-other}.missing`,
      '$counter.$member',
      '',
    ].join('\n'),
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

  expect(
    targets.map(({ instance, member, operation }) => [instance?.name, member.name, operation]),
  ).toEqual([
    ['counter', 'increment', 'method'],
    ['counter', 'increment', 'method'],
    ['counter', 'count', 'get'],
    ['counter', 'count', 'set'],
  ]);
  expect(semantic(scenario.items)).toMatchObject([
    {
      message: '$counter.missing is not defined in class Counter.',
      range: { start: { line: 4 } },
    },
  ]);
}

function ignoreUnboundVariables() {
  const scenario = fixture(
    [
      '$counter.unknown',
      'z.cls.new Counter counter',
      'other() { local counter=some_command; $counter.unknown; }',
      'if false; then z.cls.new Counter conditional; fi',
      '$conditional.unknown',
      '',
    ].join('\n'),
    counterClass,
  );

  expect(semantic(scenario.items)).toEqual([]);
}
