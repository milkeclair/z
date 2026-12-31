import { describe, expect, test } from 'vitest';
import { providerSession } from '../server/providerSession';

const open = providerSession();

// 値の引用や展開によらず、確定した名前に対応する引数の説明を返す。
async function expectOptionHover(source: string): Promise<void> {
  const request = await open(source);

  const hover = await request.hover();

  expect(hover).toMatchObject({
    contents: { value: expect.stringContaining('option two') },
  });
}

// 同じ位置パラメータの説明は、関数内で確定した別名にだけ引き継ぐ。
async function expectLocalHover(body: string, expected: string | null): Promise<void> {
  const request = await open(`# $1: local first\nowner() { ${body} }\n`);

  const hover = await request.hover();

  if (expected === null) {
    expect(hover).toBeNull();
  } else {
    expect(hover).toMatchObject({
      contents: { value: expect.stringContaining(expected) },
    });
  }
}

describe('argumentHover', () => {
  describe('引用された名前付き引数を参照する場合', () => {
    test('二重引用された名前付き引数の説明を返す', () => expectOptionHover('greet "two=val¦ue"'));

    test('動的な値を持つ名前付き引数の説明を返す', () => expectOptionHover('greet "two=$val¦ue"'));

    test('単引用された名前付き引数の説明を返す', () => expectOptionHover("greet 'two=val¦ue'"));

    test('前の名前付き引数を数えず説明を選ぶ', () =>
      expectOptionHover('greet "one=value" "two=val¦ue"'));
  });
});

describe('argumentHover', () => {
  describe('別名が元の位置パラメータを指す場合', () => {
    test('直接の位置パラメータへ説明を返す', () => expectLocalHover('print "$¦1"', 'local first'));

    test('ローカル変数の別名へ説明を返す', () =>
      expectLocalHover('local value="$1"; print "$val¦ue"', 'local first'));

    test('波括弧から初期化した別名へ説明を返す', () =>
      expectLocalHover(`local value=\${1}; print "$val¦ue"`, 'local first'));

    test('別名の波括弧参照へ説明を返す', () =>
      expectLocalHover(`local value=$1; print "\${val¦ue}"`, 'local first'));
  });
});

describe('argumentHover', () => {
  describe('行継続を含む引数の別名を参照する場合', () => {
    test('行継続の後にある位置引数を別名へ引き継ぐ', () =>
      expectLocalHover('local value="$\\\n1"; print "$val¦ue"', 'local first'));

    test('波括弧内の変数名の行継続を越えて別名を読む', () =>
      expectLocalHover(`local value=$1; print "\${val\\\n¦ue}"`, 'local first'));
  });
});

describe('argumentHover', () => {
  describe('代入が別名として有効ではない場合', () => {
    test('再代入された別名へ引数説明を引き継がない', () =>
      expectLocalHover('local value=$1; value=literal; print "$val¦ue"', null));

    test('別の分岐の代入を別名として扱わない', () =>
      expectLocalHover('if true; then local value=$1; fi; print "$val¦ue"', null));

    test('入れ子の関数の代入を別名として扱わない', () =>
      expectLocalHover('nested() { local value=$1 }; print "$val¦ue"', null));

    test('パラメータに接尾辞がある代入を別名として扱わない', () =>
      expectLocalHover('local value=$1suffix; print "$val¦ue"', null));
  });
});

describe('argumentHover', () => {
  describe('名前付き引数の別名を解決する場合', () => {
    test('named hashから取得した変数に引数の説明を表示する', async () => {
      const body = 'local value=$args[option]; print "$val¦ue"';
      const request = await open(`# $option: option docs\nowner() { ${body} }\n`);

      const hover = await request.hover();

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('option docs') },
      });
    });

    test('z.arg.named直後のREPLYから取得した変数に引数の説明を表示する', async () => {
      const body = 'z.arg.named option "$@" && local value=$REPLY; print "$val¦ue"';
      const request = await open(`# $option: option docs\nowner() { ${body} }\n`);

      const hover = await request.hover();

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('option docs') },
      });
    });
  });
});
