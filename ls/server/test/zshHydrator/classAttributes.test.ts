import { describe, expect, test } from 'vitest';
import { findAll } from '../../src/zshParser/astTraversal/findAll';
import { ClassFixture } from './classFixture';

const { fixture } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('属性の初期値を取り出す場合', () => {
    test('引用全体が名前付き引数の場合に値だけの範囲を保持する', locateQuotedArgument);
    test('展開を含むdefault値の構文と値の位置を保持する', locateExpansion);
    test('defaultを省略した属性があるクラスを公開しない', rejectMissingDefault);
    test.each(['REPLY', 'reply'])('予約属性 %s を持つクラスを公開しない', (name) => {
      const file = fixture(
        ['z.cls.draw Counter', '  z.cls.attr ' + name + ' default=0', 'z.cls.drew', ''].join('\n'),
      );
      const definition = file.indexes.classes.definitions[0];

      expect(definition.publication).toBe('aborted');
      expect(definition.members.attributes).toEqual([]);
    });
    test('位置引数の初期値を名前付きdefaultとして扱わない', rejectPositionalDefault);
    test('defaultを重複指定したクラスを公開しない', rejectDuplicateDefault);
  });
});

function locateQuotedArgument() {
  const text = [
    'z.cls.draw QuotedArgument',
    "  z.cls.attr value 'default=two words'",
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('two words');
}

function locateExpansion() {
  const text = [
    'z.cls.draw DynamicDefault',
    '  z.cls.attr value default="$(print text)"',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(findAll(attribute.defaultValue, 'commandSubstitution')).toHaveLength(1);
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('$(print text)');
}

function rejectMissingDefault() {
  const file = fixture(
    ['z.cls.draw MissingDefault', '  z.cls.attr price', '  z.cls.drew', ''].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].publication).toBe('aborted');
  expect(file.indexes.classes.definitions[0].members.attributes).toEqual([]);
}

function rejectPositionalDefault() {
  const file = fixture(
    ['z.cls.draw PositionalDefault', '  z.cls.attr price 0', '  z.cls.drew', ''].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].publication).toBe('aborted');
  expect(file.indexes.classes.definitions[0].members.attributes).toEqual([]);
}

function rejectDuplicateDefault() {
  const file = fixture(
    [
      'z.cls.draw DuplicateDefault',
      '  z.cls.attr price default=0 default=1',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].publication).toBe('aborted');
  expect(file.indexes.classes.definitions[0].members.attributes).toEqual([]);
}
