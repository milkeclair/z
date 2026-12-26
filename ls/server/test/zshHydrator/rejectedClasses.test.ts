import { describe, expect, test } from 'vitest';
import { ClassFixture } from './classFixture';

const { fixture } = ClassFixture;

describe('hydrateZshFile', () => {
  describe('クラスとメソッドの範囲を識別する場合', () => {
    test('拒否した入れ子のクラスのメンバーと終端を外側へ混ぜない', isolateRejectedClass);
    test('拒否した定義のメソッド内のマーカーで外側を閉じない', ignoreRejectedBody);
    test('拒否した定義内の関数と置換のクラスを外へ混ぜない', isolateRejectedScopes);
    test('同じスコープで公開済みのクラス名を上書きしない', retainPublishedClass);
    test.each(['\n', '\r\n', '\r'])(
      '使用例のselfを契約と区別し、実際の契約を読み取る（改行 %j）',
      checkReceiver,
    );
  });
});

function isolateRejectedClass() {
  const file = fixture(
    [
      'z.cls.draw Outer',
      '  z.cls.attr kept default=0',
      '  z.cls.draw Inner',
      '    z.cls.attr leaked default=1',
      '    z.cls.drew',
      '  z.cls.attr tail default=2',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual(['Outer']);
  expect(file.indexes.classes.definitions[0].publication).toBe('published');
  expect(
    file.indexes.classes.definitions[0].members.attributes.map((attribute) => attribute.name),
  ).toEqual(['kept', 'tail']);
}

function ignoreRejectedBody() {
  const file = fixture(
    [
      'z.cls.draw Outer',
      '  z.cls.draw Rejected',
      '    z.cls.method run',
      '      z.cls.draw Business',
      '      z.cls.drew',
      '      z.cls.abort',
      '    z.cls.method.defined',
      '    z.cls.abort',
      '    z.cls.drew',
      '  z.cls.attr kept default=0',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual(['Outer']);
  expect(file.indexes.classes.definitions[0].publication).toBe('published');
  expect(
    file.indexes.classes.definitions[0].members.attributes.map((attribute) => attribute.name),
  ).toEqual(['kept']);
}

function isolateRejectedScopes() {
  const file = fixture(
    [
      'z.cls.draw Outer',
      '  z.cls.draw Rejected',
      '    helper() { z.cls.draw Hidden; z.cls.drew }',
      '    z.cls.attr ignored default="$(z.cls.drew)"',
      '    z.cls.drew',
      '  z.cls.attr kept default=0',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions.map((definition) => definition.name)).toEqual(['Outer']);
  expect(
    file.indexes.classes.definitions[0].members.attributes.map((attribute) => attribute.name),
  ).toEqual(['kept']);
  expect(
    file.indexes.definitions.flatMap((fn) => fn.syntax.header.names.map((word) => word.raw)),
  ).toContain('helper');
}

function retainPublishedClass() {
  const file = fixture(
    [
      'z.cls.draw Duplicate',
      '  z.cls.attr first default=0',
      '  z.cls.drew',
      'z.cls.draw Duplicate',
      '  z.cls.attr leaked default=1',
      '  z.cls.drew',
      '',
    ].join('\n'),
  );

  expect(file.indexes.classes.definitions).toHaveLength(1);
  expect(
    file.indexes.classes.definitions[0].members.attributes.map((attribute) => attribute.name),
  ).toEqual(['first']);
}

function checkReceiver(newline: string) {
  const text = [
    'z.cls.draw Counter',
    '  # $self [Counter<read>]: 読み取り',
    '  # example:',
    '  #   $self [Counter<write>]: 例の中だけの記述',
    "  z.cls.method value 'print read'",
    '  # example:',
    '  #   $self [Counter<read>]: 例の中だけの記述',
    "  z.cls.method update 'print write'",
    'z.cls.drew',
    '',
  ].join(newline);

  const file = fixture(text);

  expect(file.indexes.classes.definitions[0].members.methods.map(({ access }) => access)).toEqual([
    'read',
    'write',
  ]);
}
