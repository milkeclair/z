import { describe, expect, test } from 'vitest';
import { classMethodAt } from '../../src/zshHydrator/classMethodAt';
import { ClassFixture } from './classFixture';

const { fixture, source } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('宣言のスコープを識別する場合', () => {
    test('文字列・コメント・関数以外の呼出しをクラスと誤認しない', ignoreText);
    test(
      '通常の関数ごとのクラスを独立して解釈し、本体内の引数スコープを保持する',
      isolateFunctionClasses,
    );
    test('入れ子の関数にある終端名で外側のメソッドを閉じない', ignoreFunctionEnd);
    test('メソッド内のインスタンス宣言をメソッドのスコープへ結び付ける', bindMethodInstance);
    test('関数内のクラスと外側のクラスを同じ定義中の状態にしない', isolateNestedClass);
  });
});

function ignoreText() {
  const file = fixture(
    '# z.cls.draw Comment\nprint "z.cls.draw String"\ncommand z.cls.draw External\nbuiltin z.cls.new Counter object\n',
  );

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function isolateFunctionClasses() {
  const text = [
    'load() {',
    '  z.cls.draw Counter',
    '    z.cls.attr count default=0',
    '    z.cls.method increment',
    '      (( ++count ))',
    '      print "$1"',
    '    z.cls.method.defined',
    '    z.cls.method value \'"$self.count.get"\'',
    '    z.cls.drew',
    '}',
    '',
  ].join('\n');
  const file = fixture(text);
  const owner = file.indexes.definitions.find((fn) =>
    fn.syntax.header.names.some((word) => word.raw === 'load'),
  );

  expect(file.indexes.classes.definitions[0].source.scope).toBe(owner);
  expect(
    owner &&
      classMethodAt({
        classes: file.indexes.classes,
        scope: owner,
        offset: text.indexOf('print "$1"'),
      })?.name,
  ).toBe('increment');
  expect(
    classMethodAt({
      classes: file.indexes.classes,
      scope: null,
      offset: text.indexOf('print "$1"'),
    }),
  ).toBeNull();
}

function ignoreFunctionEnd() {
  const file = fixture(
    source.replace(
      '(( ++count ))',
      'helper() { z.cls.method.defined }\n    print "z.cls.method.defined"',
    ),
  );

  expect(file.indexes.classes.definitions[0].members.methods.map((method) => method.name)).toEqual([
    'increment',
    'value',
  ]);
}

function bindMethodInstance() {
  const file = fixture(source.replace('(( ++count ))', 'z.cls.new Other nested'));
  const binding = file.indexes.classes.instances.find((instance) => instance.name === 'nested');

  expect(binding?.scope.kind).toBe('classMethod');

  if (binding?.scope.kind !== 'classMethod') {
    throw new Error('Expected a method scope');
  }

  expect(binding.scope.declaration).toBe(
    file.indexes.classes.definitions[0].members.methods[0].source.declaration,
  );
}

function isolateNestedClass() {
  const text = [
    'z.cls.draw Outer',
    '  helper() {',
    '    z.cls.draw Inner',
    '      z.cls.drew',
    '  }',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual([
    'Outer',
    'Inner',
  ]);
  expect(
    file.indexes.classes.definitions.find((definition) => definition.name === 'Inner')?.source
      .scope,
  ).toBe(file.indexes.definitions[0]);
}
