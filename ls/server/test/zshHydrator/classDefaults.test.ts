import { describe, expect, test } from 'vitest';
import { ClassFixture } from './classFixture';

const { fixture } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('属性の初期値を取り出す場合', () => {
    test('defaultという属性名と名前付き初期値を区別する', resolveDefaultName);
    test('属性名より前のdefault引数を元の単語へ結び付ける', allowLeadingDefault);
    test('明示した空のdefault値を長さ0の範囲で保持する', retainEmptyValue);
    test('引用した空のdefault値を長さ0の範囲で保持する', locateEmptyString);
    test('引用した日本語の初期値を元ソースの値の位置へ結び付ける', locateJapaneseDefault);
  });
});

function resolveDefaultName() {
  const text = [
    'z.cls.draw BusinessValue',
    '  z.cls.attr default default=0',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(attribute.name).toBe('default');
  expect(attribute.nameNode).toBe(attribute.declaration.syntax.arguments[0]);
  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('0');
}

function allowLeadingDefault() {
  const file = fixture(
    ['z.cls.draw Reversed', '  z.cls.attr default=0 price', '  z.cls.drew', ''].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(attribute.name).toBe('price');
  expect(attribute.nameNode).toBe(attribute.declaration.syntax.arguments[1]);
  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[0]);
  expect(attribute.defaultValueRange.start.offset).toBe(
    attribute.defaultValue.range.start.offset + 'default='.length,
  );
}

function retainEmptyValue() {
  const file = fixture(
    ['z.cls.draw EmptyDefault', '  z.cls.attr value default=', '  z.cls.drew', ''].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(file.indexes.classes.definitions[0].publication).toBe('published');
  expect(attribute.defaultValue.raw).toBe('default=');
  expect(attribute.defaultValueRange).toEqual({
    start: attribute.defaultValue.range.end,
    end: attribute.defaultValue.range.end,
  });
}

function locateEmptyString() {
  const file = fixture(
    ['z.cls.draw QuotedEmpty', '  z.cls.attr value default=""', '  z.cls.drew', ''].join('\n'),
  );
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(attribute.defaultValueRange).toEqual({
    start: attribute.defaultValue.range.end,
    end: attribute.defaultValue.range.end,
  });
}

function locateJapaneseDefault() {
  const text = [
    'z.cls.draw QuotedDefault',
    '  z.cls.attr label default="日本語の値"',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const attribute = file.indexes.classes.definitions[0].members.attributes[0];

  expect(attribute.defaultValue).toBe(attribute.declaration.syntax.arguments[1]);
  expect(attribute.defaultValueRange.start).toEqual({
    offset: text.indexOf('日本語の値'),
    line: 1,
    character: '  z.cls.attr label default="'.length,
  });
  expect(
    text.slice(attribute.defaultValueRange.start.offset, attribute.defaultValueRange.end.offset),
  ).toBe('日本語の値');
}
