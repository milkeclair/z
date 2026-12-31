import { describe, expect, test } from 'vitest';
import { providerSession } from '../server/providerSession';

const open = providerSession();

// 同じ関数名の表記が異なっても、説明と定義位置は同じである。
async function expectGreetTarget(source: string): Promise<void> {
  const request = await open(source);

  const hover = await request.hover();

  expect(hover).toMatchObject({
    contents: { value: expect.stringContaining('Greeting') },
  });
  const definition = await request.definition();

  expect(definition).toEqual({
    uri: request.definitionUri,
    range: {
      start: { line: 6, character: 11 },
      end: { line: 6, character: 16 },
    },
  });
}

// 関数として解釈しない同名の文字列からは、定義にも説明にも到達しない。
async function expectNoTarget(source: string): Promise<void> {
  const request = await open(source);

  const definition = await request.definition();
  const hover = await request.hover();

  expect(definition).toBeNull();
  expect(hover).toBeNull();
}

describe('zDefinition', () => {
  describe('関数名の表記が異なる場合', () => {
    test('通常の関数呼び出しの定義と説明を返す', () => expectGreetTarget('gr¦eet x'));

    test('引用された関数呼び出しの定義と説明を返す', () => expectGreetTarget('"gr¦eet" x'));

    test('エスケープされた関数呼び出しの定義と説明を返す', () => expectGreetTarget('gr\\¦eet x'));
  });
});

describe('zDefinition', () => {
  describe('置換やexec経由で関数を呼び出す場合', () => {
    test('置換内の関数呼び出しの定義と説明を返す', () => expectGreetTarget('print "$(gr¦eet x)"'));

    test('execで呼び出す関数の定義と説明を返す', () => expectGreetTarget('exec gr¦eet x'));
  });
});

describe('zDefinition', () => {
  describe('引数・文字列・コメントに同名テキストがある場合', () => {
    test('引数の同名テキストから定義へ移動しない', () => expectNoTarget('print gr¦eet'));

    test('文字列の同名テキストから定義へ移動しない', () => expectNoTarget('print "gr¦eet"'));

    test('コメントの同名テキストから定義へ移動しない', () => expectNoTarget('# gr¦eet'));
  });
});

describe('zDefinition', () => {
  describe('リダイレクトやヒアドキュメントに同名テキストがある場合', () => {
    test('リダイレクト先の同名テキストから定義へ移動しない', () =>
      expectNoTarget('print > gr¦eet'));

    test('ヒアドキュメント内の同名テキストから定義へ移動しない', () =>
      expectNoTarget('print <<END\ngr¦eet\nEND'));
  });
});

describe('zDefinition', () => {
  describe('条件式・算術式や代入・変数参照の場合', () => {
    test('条件式の同名テキストから定義へ移動しない', () => expectNoTarget('[[ gr¦eet ]]'));

    test('算術式の同名テキストから定義へ移動しない', () => expectNoTarget('(( gr¦eet ))'));

    test('代入値の同名テキストから定義へ移動しない', () => expectNoTarget('value=gr¦eet'));

    test('変数の同名テキストから定義へ移動しない', () => expectNoTarget('$gr¦eet'));
  });
});

describe('zDefinition', () => {
  describe('commandとbuiltinで関数の検索を制限する場合', () => {
    test('command指定の同名テキストから定義へ移動しない', () => expectNoTarget('command gr¦eet'));

    test('builtin指定の同名テキストから定義へ移動しない', () => expectNoTarget('builtin gr¦eet'));
  });
});
