import { describe, expect, test } from 'vitest';
import { classMethodAt } from '../../src/zshHydrator/classMethodAt';
import { ClassFixture } from './classFixture';

const { fixture } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('クラスとメソッドの範囲を識別する場合', () => {
    test('メソッド本体のdrawとdrewを終了マーカーとして扱わない', ignoreNestedDraw);
    test('論理演算・パイプ・非同期実行中のmethod.definedでメソッドを閉じない', ignoreChainedEnd);
    test('Zshグループ内の属性をクラス宣言に追加する', collectGroupedAttribute);
  });
});

function ignoreNestedDraw() {
  const text = [
    'z.cls.draw MethodMarkers',
    '  z.cls.method run',
    '    z.cls.draw Business',
    '    z.cls.drew',
    '  z.cls.method.defined',
    '  z.cls.drew',
    '',
  ].join('\n');
  const file = fixture(text);
  const method = file.indexes.classes.definitions[0].members.methods[0];

  expect(file.indexes.classes.definitions[0].publication).toBe('published');
  expect(method.body.kind).toBe('block');

  if (method.body.kind !== 'block') {
    throw new Error('Expected a block method');
  }

  expect(text.slice(method.body.range.start.offset, method.body.range.end.offset)).toContain(
    'z.cls.drew',
  );
  expect(method.body.end?.start.offset).toBe(text.indexOf('z.cls.method.defined'));
}

function ignoreChainedEnd() {
  const text = [
    'z.cls.draw MethodBoundary',
    '  z.cls.method run',
    '    true && z.cls.method.defined',
    '    print value | z.cls.method.defined',
    '    z.cls.method.defined &',
    '    print tail',
    '  z.cls.method.defined',
    '  z.cls.drew',
    '',
  ].join('\n');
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
      offset: text.indexOf('print tail'),
    }),
  ).toBe(method);
}

function collectGroupedAttribute() {
  const file = fixture(
    ['z.cls.draw Grouped; {', '  z.cls.attr price default=0', '  z.cls.drew', '}', ''].join('\n'),
  );

  expect(file.indexes.classes.definitions[0].publication).toBe('published');
  expect(
    file.indexes.classes.definitions[0].members.attributes.map((attribute) => attribute.name),
  ).toEqual(['price']);
}
