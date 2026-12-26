import { describe, expect, test } from 'vitest';
import { classesFromAst } from '../../src/zshHydrator/classes/classesFromAst';
import { classInformationOf } from '../../src/zshHydrator/classes/classInformationOf';
import { hydrateAst } from '../../src/zshHydrator/hydrate';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { mapAst } from '../../src/zshParser/astTraversal/map';
import { ClassFixture } from './classFixture';

const { fixture } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('ASTと索引の参照を照合する場合', () => {
    test('子のコマンドに情報を付加しても初期値のWord参照が古くならない', retainUpdatedWord);
    test('既存のクラス付加情報が入力に残っていても現在の構文から更新する', clearStaleInformation);
    test('クラス・属性・メソッド・インスタンスの情報を既存の構文ノードへ付加する', hydrateCommands);
    test('索引と属性値・名前が返却ASTと同じノードを参照する', shareSyntaxNodes);
  });
});

function retainUpdatedWord() {
  const file = fixture(
    [
      'z.cls.draw Holder',
      '  z.cls.attr value default="$(z.cls.new Other inside)"',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  const binding = file.indexes.classes.instances.find((item) => item.name === 'inside');

  expect(binding).toBeDefined();
  expect(findAll(attribute.defaultValue, 'simpleCommand')).toContain(binding?.source.declaration);
  expect(file.indexes.classes.definitions[0].source.file).toBe(file.analysis.ast);
}

function clearStaleInformation() {
  const information = classInformationOf(
    fixture().indexes.classes.definitions[0].source.declaration,
  );

  if (!information) {
    throw new Error('Expected class information');
  }

  const ordinary = fixture('print hello\n');
  const stale = mapAst(ordinary.analysis.ast, {
    transform: { simpleCommand: (node) => ({ ...node, hydration: information }) },
  });
  const refreshed = hydrateAst({ ast: stale, source: 'print hello\n' });

  expect(findAll(refreshed, 'simpleCommand').map(classInformationOf)).toEqual([null]);
  expect(classesFromAst(refreshed).definitions).toEqual([]);
  expect(findAll(stale, 'simpleCommand').map(classInformationOf)).toEqual([information]);
}

function hydrateCommands() {
  const file = fixture();
  const definition = file.indexes.classes.definitions[0];

  expect(definition).toMatchObject({
    kind: 'classDefinition',
    name: 'Counter',
    publication: 'published',
  });
  expect(definition.source.declaration.kind).toBe('simpleCommand');
  expect(classInformationOf(definition.source.declaration)?.kind).toBe('classDefinition');
  expect(definition.members.attributes.map((item) => item.name)).toEqual(['count']);
  expect(definition.members.methods.map((item) => item.name)).toEqual(['increment', 'value']);
  expect(file.indexes.classes.instances[0]).toMatchObject({
    kind: 'classInstance',
    className: 'Counter',
    name: 'object',
  });
}

function shareSyntaxNodes() {
  const file = fixture();
  const commands = findAll(file.analysis.ast, 'simpleCommand');
  const definition = file.indexes.classes.definitions[0];

  expect(commands).toContain(definition.source.declaration);
  expect(definition.source.nameNode).toBe(definition.source.declaration.syntax.arguments[0]);
  const attribute = definition.members.attributes[0];

  expect(commands).toContain(attribute.declaration);
  expect(attribute.nameNode).toBe(attribute.declaration.syntax.arguments[0]);
  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(file.indexes.classes.instances[0].source.nameNode).toBe(
    file.indexes.classes.instances[0].source.declaration.syntax.arguments[1],
  );
  expect(classesFromAst(file.analysis.ast)).toEqual(file.indexes.classes);
}
