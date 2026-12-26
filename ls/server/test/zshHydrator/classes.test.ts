import { describe, expect, test } from 'vitest';
import { classesFromAst } from '../../src/zshHydrator/classes/classesFromAst';
import { ClassFixture } from './classFixture';

const { fixture } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('クラスの定義と索引を付加する場合', () => {
    test('重複した本体収集形式のメソッドはクラスを破棄する', rejectRepeatedBlock);
    test('重複した引数形式のメソッドは元の本体を保持する', retainInlineBody);
    test('重複した属性は元の初期値を保持しクラスを破棄する', retainFirstDefault);
    test('索引の再構築が既存索引を変更せず返却ASTの参照を保持する', rebuildIndex);
  });
});

function rejectRepeatedBlock() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      "  z.cls.method run ':'",
      '  z.cls.method run',
      '  z.cls.method.defined',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].publication).toBe('aborted');
  expect(file.indexes.classes.definitions[0].members.methods).toHaveLength(1);
}

function retainInlineBody() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      "  z.cls.method run 'print first'",
      "  z.cls.method run 'print second'",
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const definition = file.indexes.classes.definitions[0];
  const method = definition.members.methods[0];

  expect(definition.publication).toBe('published');
  expect(definition.members.methods).toHaveLength(1);
  expect(method.body.kind).toBe('inline');

  if (method.body.kind !== 'inline') {
    throw new Error('Expected an inline method');
  }

  expect(method.body.value.raw).toBe("'print first'");
}

function retainFirstDefault() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      '  z.cls.attr value default=first',
      '  z.cls.attr value default=second',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const definition = file.indexes.classes.definitions[0];

  expect(definition.publication).toBe('aborted');
  expect(definition.members.attributes).toHaveLength(1);
  expect(definition.members.attributes[0].defaultValue.raw).toBe('default=first');
}

function rebuildIndex() {
  const file = fixture();
  const original = file.indexes.classes;
  const rebuilt = classesFromAst(file.analysis.ast);

  expect(rebuilt).toEqual(original);
  expect(rebuilt.definitions).not.toBe(original.definitions);
  expect(rebuilt.definitions[0].members.attributes).not.toBe(
    original.definitions[0].members.attributes,
  );
  expect(rebuilt.definitions[0].members.attributes[0].defaultValue).toBe(
    original.definitions[0].members.attributes[0].defaultValue,
  );
  expect(rebuilt.instances[0].source.declaration).toBe(original.instances[0].source.declaration);
}
