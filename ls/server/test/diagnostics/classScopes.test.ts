import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics as semantic } from '../support/callDiagnostics';
import { ClassFixture } from './classFixture';

const { counterClass, fixture } = ClassFixture;

describe('validateTextDocument', () => {
  describe('インスタンスが属するスコープを解決する場合', () => {
    test('同名の変数をスコープごとに異なるクラスへ解決する', resolveScopedInstances);
    test(
      'プロジェクト外の文書はプロジェクトと文書内のクラスを使い、文書内の定義は外へ漏れない',
      isolateOutsideDocument,
    );
    test('外側の関数の引数使用へメソッド内の引数を混ぜない', isolatePositionalUsage);
    test('メソッドの名前付き引数取得を外側の引数使用へ混ぜない', isolateNamedUsage);
  });
});

function resolveScopedInstances() {
  const arrayClass = [
    'z.cls.draw ArrayBox',
    '  z.cls.method fill',
    '    :',
    '  z.cls.method.defined',
    '  z.cls.drew',
    '',
  ].join('\n');
  const source = [
    'z.cls.new Counter counter',
    '$counter.increment',
    'inner() {',
    '  local counter=""',
    '  z.cls.new ArrayBox counter',
    '  $counter.fill',
    '  $counter.increment',
    '}',
    '$counter.count.get',
    '$counter.fill',
    '',
  ].join('\n');

  const scenario = fixture(source, counterClass + arrayClass);

  expect(semantic(scenario.items).map((item) => item.message)).toEqual([
    '$counter.increment is not defined in class ArrayBox.',
    '$counter.fill is not defined in class Counter.',
  ]);
}

function outsideFixture() {
  const scenario = fixture('z.cls.new Local leaked\n$leaked.value\n', counterClass);
  const outside = outsideDocument(scenario.snapshot.hydrator.projectRoot);
  const analysis = analyzeFixture({
    projectRoot: scenario.snapshot.hydrator.projectRoot,
    documents: [scenario.document, outside],
    environment: scenario.diagnostics.context.environment,
    previous: scenario,
  });

  return { scenario, outside, ...analysis };
}

function outsideDocument(root: string) {
  return TextDocument.create(
    pathToFileURL(path.join(path.dirname(root), 'outside.zsh')).href,
    'shellscript',
    1,
    [
      'z.cls.draw Local',
      '  z.cls.method value "REPLY=1"',
      '  z.cls.drew',
      'z.cls.new Counter counter',
      '$counter.increment',
      'z.cls.new Local local_object',
      '$local_object.value',
      '$counter.value',
      '$local_object.increment',
      '',
    ].join('\n'),
  );
}

function isolateOutsideDocument() {
  const { scenario, outside, snapshot, diagnostics } = outsideFixture();

  expect(diagnostics.files.get(outside.uri)?.source.project).toBe(false);
  expect(
    semantic(validateTextDocument({ diagnostics, textDocument: outside })).map(
      (item) => item.message,
    ),
  ).toEqual([
    '$counter.value is not defined in class Counter.',
    '$local_object.increment is not defined in class Local.',
  ]);

  const report = diagnostics.files.get(scenario.document.uri);

  if (!report) {
    throw new Error('Expected caller diagnostics');
  }

  const analysis = analyzeCalls({
    project: { files: snapshot.hydrator.files, targets: snapshot.targets },
    source: {
      file: report.source.file,
      calls: report.source.facts.calls,
      context: diagnostics.context,
    },
  });

  expect(semantic(report.items)).toEqual([]);
  expect(analysis.classTargets.size).toBe(0);
}

function isolatePositionalUsage() {
  const source = [
    '# $1: loader argument',
    'load() {',
    '  z.cls.draw Counter',
    '    z.cls.attr count default=0',
    '    z.cls.method increment',
    '      print "$1"',
    '    z.cls.method.defined',
    '    z.cls.drew',
    '}',
    '',
  ].join('\n');
  const scenario = fixture('', source);

  expect(
    scenario.diagnostics.files
      .get(scenario.definitionUri)
      ?.items.filter((item) => item.code === 'unused-argument'),
  ).toHaveLength(1);
}

function isolateNamedUsage() {
  const source = [
    '# $option: loader option',
    'load() {',
    '  z.cls.draw Counter',
    '    z.cls.attr count default=0',
    '    z.cls.method increment',
    '      z.arg.named option "$@"',
    '    z.cls.method.defined',
    '    z.cls.drew',
    '}',
    '',
  ].join('\n');
  const scenario = fixture('', source);

  expect(
    scenario.diagnostics.files
      .get(scenario.definitionUri)
      ?.items.filter((item) => item.code === 'unused-argument'),
  ).toHaveLength(1);
}
