import { describe, expect, test } from 'vitest';
import { analyzeCalls } from '../../src/diagnostics/calls';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { SelfFixture } from './selfFixture';

const { fixture } = SelfFixture;

describe('analyzeCalls', () => {
  describe('コード引数内でselfを解決する場合', () => {
    test('引数で渡す本体のselfを元のメソッドとクラスへ結び付ける', resolveInlineBody);
    test('引数形式の本体のselfの診断を元の引用内へ対応付ける', mapInlinePosition);
    test('入れ子のコード引数にあるselfの診断を元のソース位置へ戻す', mapNestedPosition);
    test('コード引数内の通常の関数を越えてselfを推測しない', ignoreEmbeddedFunction);
  });
});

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
  const method = definition.members.methods[0];

  expect(method.body.kind).toBe('inline');

  if (method.body.kind !== 'inline') {
    throw new Error('Expected an inline method');
  }

  expect(program.embedding.word).toBe(method.body.value);
  expect(program.document.root).toBe(scenario.report.source.file);
  expect(target.definition).toBe(definition);
  expect(target.member).toBe(definition.members.attributes[0]);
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
