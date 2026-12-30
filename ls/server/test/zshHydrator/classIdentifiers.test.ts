import { describe, expect, test } from 'vitest';
import { classMethodAt } from '../../src/zshHydrator/classMethodAt';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import { ClassFixture } from './classFixture';

const { fixture, source } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('クラスの定義と索引を付加する場合', () => {
    test('実行時と同じ予約接頭辞だけを除外する', excludeReservedPrefix);
    test('クラスのないASTは追加コピーせず返す', reuseOrdinaryAst);
    test('深い構文内の終了名ではメソッドを閉じない', ignoreNestedEnd);
    test('変数で指定したクラス名を決め打ちしない', ignoreDynamicName);
    test('予約済みのクラス名を登録しない', rejectReservedClass);
    test('不正な名前でインスタンスを登録しない', rejectInvalidBinding);
    test('変数名のないインスタンス宣言を登録しない', rejectMissingBinding);
    test('不正なクラス名で定義を開始しない', rejectInvalidClass);
  });
  describe('ASTと索引の参照を照合する場合', () => {
    test('同名のインスタンスを宣言元の関数スコープへ結び付ける', bindInstanceScope);
  });
});

function excludeReservedPrefix() {
  const file = fixture(
    ['z.cls.draw __z_cls_Box', '  z.cls.attr __z_cls_value default=0', '  z.cls.drew', ''].join(
      '\n',
    ),
  );

  expect(file.indexes.classes.definitions[0].name).toBe('__z_cls_Box');
  expect(file.indexes.classes.definitions[0].members.attributes[0].name).toBe('__z_cls_value');
}

function reuseOrdinaryAst() {
  const text = 'print hello\n';
  const file = fixture(text);

  expect(hydrateAst({ ast: file.analysis.ast, source: text })).toBe(file.analysis.ast);
}

function ignoreNestedEnd() {
  const text = source.replace(
    '(( ++count ))',
    'if true; then z.cls.method.defined; fi\n    print deeper',
  );
  const file = fixture(text);
  const method = file.indexes.classes.definitions[0].members.methods[0];

  expect(method.body.kind).toBe('block');

  if (method.body.kind !== 'block') {
    throw new Error('Expected a block method');
  }

  expect(method.body.end?.start.offset).toBe(text.lastIndexOf('z.cls.method.defined'));
  expect(
    classMethodAt({
      classes: file.indexes.classes,
      scope: null,
      offset: text.indexOf('print deeper'),
    }),
  ).toBe(method);
}

function ignoreDynamicName() {
  const file = fixture('z.cls.new $class object\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectReservedClass() {
  const file = fixture('z.cls.new z_cls_reserved object\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectInvalidBinding() {
  const file = fixture('z.cls.new Counter bad-name\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectMissingBinding() {
  const file = fixture('z.cls.new Counter\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function rejectInvalidClass() {
  const file = fixture('z.cls.draw bad-name\n');

  expect(file.indexes.classes.definitions).toEqual([]);
  expect(file.indexes.classes.instances).toEqual([]);
}

function bindInstanceScope() {
  const file = fixture(
    'z.cls.new Counter object\nload() { local object=""; z.cls.new Other object; }\n',
  );

  expect(file.indexes.classes.instances[0].scope.kind).toBe('file');
  const binding = file.indexes.classes.instances[1];

  expect(binding.scope.kind).toBe('function');

  if (binding.scope.kind !== 'function') {
    throw new Error('Expected function ownership');
  }

  expect(binding.scope.declaration).toBe(file.indexes.definitions[0]);
}
