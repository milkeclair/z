import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { validateTextDocument } from '../../src/diagnosticSnapshot/document';
import { analyzeFixture } from '../support/analyzeFixture';
import { callDiagnostics as semantic } from '../support/callDiagnostics';
import { ClassFixture } from './classFixture';

const { counterClass, fixture } = ClassFixture;

describe('validateTextDocument', () => {
  describe('クラスDSLを診断する場合', () => {
    test('引数形式のメソッド本体は共通のコード引数解析で元位置に診断する', checkInlineBody);
    test('別ファイルのクラスに存在しないメンバー名を診断する', checkExternalMember);
    test('メソッド内の未定義コマンドを元ファイルの位置で診断する', checkMethodCommand);
    test('メソッド名の変更で未編集の呼び出し元を再診断する', refreshEditedMethod);
    test('入れ子の関数や文字列内の終了名でメソッドを閉じない', ignoreNestedTerminator);
  });
});

function checkInlineBody() {
  const source = counterClass.replace(
    'z.cls.method increment\n    (( ++count ))\n  z.cls.method.defined',
    "z.cls.method increment 'missing_inline_method'",
  );
  const scenario = fixture('', source);
  const diagnostics =
    scenario.diagnostics.files
      .get(scenario.definitionUri)
      ?.items.filter((item) => item.code === 'undefined-command') ?? [];

  expect(diagnostics).toHaveLength(1);
  expect(diagnostics[0].message).toContain('missing_inline_method');
  expect(diagnostics[0].range.start.line).toBe(2);
}

function checkExternalMember() {
  const scenario = fixture(
    'z.cls.new Counter counter\n$counter.increment\n$counter.count.get\n$counter.count.set 3\n$counter.typo\n',
    counterClass,
  );

  expect(semantic(scenario.items)).toMatchObject([
    {
      code: 'undefined-command',
      message: '$counter.typo is not defined in class Counter.',
    },
  ]);
}

function checkMethodCommand() {
  const source = counterClass.replace('(( ++count ))', 'missing_inside_method');
  const scenario = fixture('', source);

  expect(
    semantic(scenario.diagnostics.files.get(scenario.definitionUri)?.items ?? []),
  ).toMatchObject([
    {
      code: 'undefined-command',
      range: { start: { line: 3, character: 4 } },
    },
  ]);
}

function refreshEditedMethod() {
  const scenario = fixture('z.cls.new Counter counter\n$counter.increment\n', counterClass);

  expect(semantic(scenario.items)).toEqual([]);

  const changed = TextDocument.create(
    scenario.definitionUri,
    'shellscript',
    1,
    counterClass.replace('z.cls.method increment', 'z.cls.method reset'),
  );

  const { diagnostics: next } = analyzeFixture({
    projectRoot: scenario.snapshot.hydrator.projectRoot,
    documents: [scenario.document, changed],
    previous: scenario,
    environment: scenario.diagnostics.context.environment,
  });

  expect(
    semantic(validateTextDocument({ diagnostics: next, textDocument: scenario.document })),
  ).toMatchObject([{ code: 'undefined-command' }]);
}

function ignoreNestedTerminator() {
  const source = counterClass.replace(
    '(( ++count ))',
    'helper() { z.cls.method.defined }\n    print "z.cls.method.defined"\n    z.cls.method imaginary',
  );
  const scenario = fixture(
    'z.cls.new Counter counter\n$counter.increment\n$counter.imaginary\n',
    source,
  );

  expect(semantic(scenario.items)).toHaveLength(1);
  expect(semantic(scenario.items)[0]?.message).toContain('counter.imaginary');
}
