import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { emptyShellEnvironment } from '../../src/diagnostics/shellEnvironment';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { writeClassApi } from '../support/classApi';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  temporaryDirectories.cleanup();
});

const runCode = '# $1 [code]: body\nrun_code() { eval "$1" }\n';

const counterMemberCalls = 3;
const counter = [
  'z.cls.draw Counter',
  '  z.cls.attr count default=0',
  '  z.cls.attr self default=business',
  '  z.cls.method increment',
  '    "$self.count.get"',
  '    "$self.count.set" 1',
  '  z.cls.method.defined',
  '  z.cls.method twice',
  '    "$self.increment"',
  '  z.cls.method.defined',
  '  z.cls.drew',
  '',
].join('\n');

function fixture(source = counter) {
  const root = temporaryDirectories.create('z-self-diag-');
  writeClassApi(root);

  const document = TextDocument.create(
    pathToFileURL(path.join(root, 'class.zsh')).href,
    'shellscript',
    1,
    runCode + source,
  );
  const snapshot = refreshFunctionSnapshot({ projectRoot: root, documents: [document] });
  const diagnostics = refreshDiagnosticSnapshot({ snapshot, environment: emptyShellEnvironment() });
  const report = diagnostics.files.get(document.uri);

  if (!report) {
    throw new Error('Expected class diagnostics');
  }

  const analysis = analyzeCalls({
    project: { files: snapshot.hydrator.files, targets: snapshot.targets },
    source: {
      file: report.source.file,
      calls: report.source.facts.calls,
      context: diagnostics.context,
    },
  });

  return { snapshot, diagnostics, document, report, analysis };
}

describe('analyzeCalls', () => {
  describe('メソッドのself参照を解決する場合', () => {
    test('所有メソッドのクラスからメソッドと属性を実際の宣言へ解決する', resolveReceiverMembers);

    test('既知のselfのメンバーのタイプミスを元の位置へ診断する', reportUnknownMember);

    test(`無引用の$selfと波括弧付きの\${self}からクラスを解決する`, resolveUnquotedReceiver);

    test('selfという属性名をインスタンス参照のselfと区別する', distinguishSelfAttribute);

    test('メソッド外のself参照をクラスへ結び付けない', ignoreOutsideMethod);

    test('入れ子の通常の関数で宣言したselfを外側のクラスへ結び付けない', ignoreLocalReceiver);

    test('通常の関数で未宣言のselfを外側のクラスへ結び付けない', ignoreNestedFunction);

    test(
      '匿名関数で新しいselfを宣言したスコープへ外側の所属を持ち込まない',
      ignoreAnonymousBinding,
    );

    test('通常の関数内で定義したクラスのメソッドへselfを結び付ける', resolveLocalClass);

    test('別のクラスに同名メソッドがあっても実際の所有クラスだけを使う', selectDeclaringClass);
  });
  describe('コード引数内でselfを解決する場合', () => {
    test('引数で渡す本体のselfを元のメソッドとクラスへ結び付ける', resolveInlineBody);

    test('引数形式の本体のselfの診断を元の引用内へ対応付ける', mapInlinePosition);

    test('入れ子のコード引数にあるselfの診断を元のソース位置へ戻す', mapNestedPosition);

    test('コード引数内の通常の関数を越えてselfを推測しない', ignoreEmbeddedFunction);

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

function resolveReceiverMembers() {
  const scenario = fixture();
  const targets = [...scenario.analysis.classTargets.values()].flat();
  const definition = scenario.report.source.file.indexes.classes.definitions[0];

  expect(targets.map((target) => target.operation)).toEqual(['get', 'set', 'method']);
  expect(targets.map((target) => target.member.name)).toEqual(['count', 'count', 'increment']);
  expect(targets.every((target) => target.definition === definition)).toBe(true);
  expect(targets.every((target) => target.instance === null)).toBe(true);
  expect(targets[0].member).toBe(definition.attributes[0]);
  expect(targets[2].member).toBe(definition.methods[0]);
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
  expect(targets[2].member).toBe(definition.attributes[1]);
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
  expect(definition.scope).toBe(owner);
  expect(target.member).toBe(definition.attributes[0]);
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
  expect(targets[3].member).toBe(other.attributes[0]);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toMatchObject([
    { message: '$self.count.get is not defined in class Other.' },
  ]);
}

function resolveInlineBody() {
  const scenario = fixture(
    [
      'z.cls.draw Inline',
      '  z.cls.attr count default=0',
      '  z.cls.method value \'"$self.count.get"\'',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const program = scenario.report.codePrograms[0];

  if (!program) {
    throw new Error('Expected an inline code program');
  }

  const analysis = analyzeCalls({
    project: { files: scenario.snapshot.hydrator.files, targets: scenario.snapshot.targets },
    source: {
      file: program.document.parsed,
      calls: findAll(program.document.parsed.analysis.ast, 'simpleCommand'),
      context: scenario.diagnostics.context,
    },
    options: {
      scopes: [
        {
          file: scenario.report.source.file,
          offset: program.embedding.word.range.start.offset,
        },
      ],
    },
  });
  const target = [...analysis.classTargets.values()].flat()[0];
  const definition = scenario.report.source.file.indexes.classes.definitions[0];
  const method = definition.methods[0];

  expect(method.body.kind).toBe('inline');

  if (method.body.kind !== 'inline') {
    throw new Error('Expected an inline method');
  }

  expect(program.embedding.word).toBe(method.body.value);
  expect(program.document.root).toBe(scenario.report.source.file);
  expect(target.definition).toBe(definition);
  expect(target.member).toBe(definition.attributes[0]);
  expect(target.operation).toBe('get');
  expect(target.instance).toBeNull();
}

function mapInlinePosition() {
  const scenario = fixture(
    ['z.cls.draw Inline', '  z.cls.method value \'"$self.typo"\'', '  z.cls.drew', ''].join('\n'),
  );
  const items = scenario.report.items.filter((item) => item.code === 'undefined-command');
  const offset = scenario.document.getText().indexOf('"$self.typo"');

  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    message: '$self.typo is not defined in class Inline.',
    range: { start: scenario.document.positionAt(offset) },
  });
}

function mapNestedPosition() {
  const scenario = fixture(
    [
      'z.cls.draw InlineNested',
      '  z.cls.method value \'run_code "\\$self.typo"\'',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const items = scenario.report.items.filter((item) => item.code === 'undefined-command');
  const offset = scenario.document.getText().indexOf('\\$self.typo');

  expect(scenario.report.codePrograms).toHaveLength(2);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    message: '$self.typo is not defined in class InlineNested.',
    range: { start: scenario.document.positionAt(offset) },
  });
}

function ignoreEmbeddedFunction() {
  const scenario = fixture(
    [
      'z.cls.draw InlineHelper',
      '  z.cls.method value \'helper() { "$self.typo" }; helper\'',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(scenario.report.codePrograms).toHaveLength(1);
  expect(scenario.report.items.filter((item) => item.code === 'undefined-command')).toEqual([]);
}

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
    scenario.report.source.file.indexes.classes.definitions[0]?.methods.map(({ name, access }) => [
      name,
      access,
    ]),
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
