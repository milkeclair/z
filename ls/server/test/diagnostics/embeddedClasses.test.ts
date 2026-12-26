import { describe, expect, test } from 'vitest';
import { callDiagnostics as semantic } from '../support/callDiagnostics';
import { ClassFixture } from './classFixture';

const { counterClass, fixture } = ClassFixture;

describe('validateTextDocument', () => {
  describe('クラスの宣言元を照合する場合', () => {
    test('コード引数内のインスタンスをその引数内で解決する', resolveEmbeddedInstance);
    test(
      'コード引数内のクラスはそのコード内で解決し、プロジェクトへ漏れない',
      isolateEmbeddedClass,
    );
    test('defaultを省略した属性を通常の必須引数診断で報告する', checkRequiredDefault);
    test('公開済みクラスの属性を解決し、拒否されたクラスの属性を報告する', ignoreRejectedAttribute);
  });
});

function resolveEmbeddedInstance() {
  const api = '# $1 [code]: body\nrun() { eval "$1" }\n';
  const scenario = fixture(
    "run 'z.cls.new Counter inside; $inside.missing'\n$inside.missing\n",
    counterClass + api,
  );

  expect(semantic(scenario.items)).toHaveLength(1);
  expect(semantic(scenario.items)[0]).toMatchObject({
    message: '$inside.missing is not defined in class Counter.',
    range: { start: { line: 0 } },
  });
}

function isolateEmbeddedClass() {
  const api = '# $1 [code]: body\nrun() { eval "$1" }\n';
  const text = [
    "run 'z.cls.draw Local",
    '  z.cls.method value "REPLY=1"',
    '  z.cls.drew',
    'z.cls.new Local local_object',
    "$local_object.missing'",
    'z.cls.new Local outside',
    '$outside.missing',
    '',
  ].join('\n');
  const scenario = fixture(text, api);

  expect(semantic(scenario.items)).toHaveLength(1);
  expect(semantic(scenario.items)[0].message).toBe(
    '$local_object.missing is not defined in class Local.',
  );

  const report = scenario.diagnostics.files.get(scenario.document.uri);
  const program = report?.codePrograms.find((entry) =>
    entry.document.parsed.indexes.classes.definitions.some(
      (definition) => definition.name === 'Local',
    ),
  );
  const definition = program?.document.parsed.indexes.classes.definitions[0];

  expect(definition?.name).toBe('Local');
  expect(definition?.source.file).toBe(program?.document.parsed.analysis.ast);
  expect(definition?.members.methods.map((method) => method.name)).toEqual(['value']);
  expect(
    program?.document.parsed.indexes.classes.instances.map((instance) => instance.name),
  ).toEqual(['local_object']);
  expect(program?.document.root).toBe(report?.source.file);
}

function checkRequiredDefault() {
  const scenario = fixture(
    '',
    ['z.cls.draw MissingDefault', '  z.cls.attr price', '  z.cls.drew', ''].join('\n'),
  );
  const items = scenario.diagnostics.files.get(scenario.definitionUri)?.items ?? [];

  expect(semantic(items)).toMatchObject([
    {
      code: 'missing-named-argument',
      message: 'Missing required named argument: default',
    },
  ]);
  expect(
    scenario.snapshot.hydrator.files.get('definition.zsh')?.indexes.classes.definitions[0]
      .publication,
  ).toBe('aborted');
}

function ignoreRejectedAttribute() {
  const definitions = [
    'z.cls.draw Outer',
    '  z.cls.draw Rejected',
    '    z.cls.attr leaked default=0',
    '    z.cls.drew',
    '  z.cls.attr kept default=1',
    '  z.cls.drew',
    '',
  ].join('\n');
  const scenario = fixture(
    ['z.cls.new Outer object', '$object.kept.get', '$object.leaked.get', ''].join('\n'),
    definitions,
  );

  expect(semantic(scenario.items)).toMatchObject([
    {
      code: 'undefined-command',
      message: '$object.leaked.get is not defined in class Outer.',
    },
  ]);
}
