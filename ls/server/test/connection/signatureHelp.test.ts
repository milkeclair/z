import { afterEach, describe, expect, test, vi } from 'vitest';
import { zSignatureHelp } from '../../src/connection/signatureHelp';
import { createProviderFixture } from './providerFixture';

const fixture = createProviderFixture();

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanup();
});

describe('zSignatureHelp', () => {
  describe('引数の型を呼び出し形式で表示する場合', () => {
    test('型がない名前付き引数は名前と等号を表示する', () => {
      const { request } = fixture.prepare(
        'helper behavior=¦',
        '# $behavior?: option\nhelper() { : }\n',
      );

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        signatures: [{ label: 'helper [behavior=]', parameters: [{ label: 'behavior=' }] }],
      });
    });

    test('名前付き引数の等号の後へcode型を表示する', () => {
      const { request } = fixture.prepare(
        'helper behavior=¦',
        '# $behavior? [code]: option\nhelper() { : }\n',
      );

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        signatures: [
          { label: 'helper [behavior= [code]]', parameters: [{ label: 'behavior= [code]' }] },
        ],
      });
    });

    test('位置番号の後へcode型を表示する', () => {
      const { request } = fixture.prepare('helper ¦', '# $1 [code]: command\nhelper() { : }\n');

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        signatures: [{ label: 'helper $1 [code]', parameters: [{ label: '$1 [code]' }] }],
      });
    });
  });

  describe('署名と個々の引数情報を組み立てる場合', () => {
    test('任意の引数は署名でのみ角括弧を付け、個別表示の順序も維持する', () => {
      const definitions = [
        '# $1 [code]: first',
        "# $2? [code | 'skip']: second",
        '# $behavior?: named',
        'helper() { : }',
      ].join('\n');
      const { request } = fixture.prepare('helper ¦', definitions);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        signatures: [
          {
            label: "helper $1 [code] [$2 [code | 'skip']] [behavior=]",
            parameters: [
              { label: '$1 [code]', documentation: { value: 'first' } },
              { label: "$2 [code | 'skip']", documentation: { value: 'second' } },
              { label: 'behavior=', documentation: { value: 'named' } },
            ],
          },
        ],
      });
    });
  });

  describe('位置引数を選ぶ場合', () => {
    test('最初の位置引数を入力中は第1引数を選ぶ', () => {
      const source = 'greet ¦';
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('空白を含む引数の後は第2引数を選ぶ', () => {
      const source = 'greet "hello world" ¦';
      const index = 1;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('改行を含む引数の後は第2引数を選ぶ', () => {
      const source = 'greet "hello\nworld" ¦';
      const index = 1;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('行継続した引数の後は第2引数を選ぶ', () => {
      const source = `greet a \\\n ¦`;
      const index = 1;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });
  });

  describe('名前付き引数を位置引数と区別する場合', () => {
    test('名前付き引数を位置引数として数えない', () => {
      const source = 'greet one=value ¦';
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('引用された名前付き引数を位置引数として数えない', () => {
      const source = 'greet "one=value" ¦';
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('供給済みの名前付き引数を除いて位置引数を選ぶ', () => {
      const source = 'greet "two=value" one=value ¦';
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('名前付き引数の後の位置引数を数える', () => {
      const source = 'greet "two=value" first ¦';
      const index = 1;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });
  });

  describe('入力中の名前付き引数の署名を選ぶ場合', () => {
    test('入力中の名前付き引数に対応する署名を選ぶ', () => {
      const source = 'greet two=val¦ue';
      const index = 3;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('二重引用された名前付き引数の署名を選ぶ', () => {
      const source = 'greet "two=val¦ue"';
      const index = 3;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('動的な値を持つ名前付き引数の署名を選ぶ', () => {
      const source = 'greet "two=$val¦ue"';
      const index = 3;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('単引用された名前付き引数の署名を選ぶ', () => {
      const source = "greet 'two=val¦ue'";
      const index = 3;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });
  });

  describe('動的な引数名を識別する場合', () => {
    test('動的な引数名を静的な名前へ対応付けない', () => {
      const source = `greet "\${key}=val¦ue"`;
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('途中に展開がある引数名を対応付けない', () => {
      const source = `greet "tw\${key}=val¦ue"`;
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });
  });

  describe('名前付き引数と複数行入力を組み合わせる場合', () => {
    test('名前付き引数の後に改行を含む位置引数があっても第2位置引数を選ぶ', () => {
      const source = 'greet one=value "hello\nworld" ¦';
      const index = 1;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('名前付き引数と行継続を含む呼び出しで第2位置引数を選ぶ', () => {
      const source = `greet one=value a \\\n ¦`;
      const index = 1;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });
  });

  describe('置換や区切りに続くコマンド内で引数を選ぶ場合', () => {
    test('コマンド置換内の引数位置を選ぶ', () => {
      const source = 'print "$(greet a ¦)"';
      const index = 1;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('パイプ先の呼び出しの引数位置を選ぶ', () => {
      const source = 'print x | greet ¦';
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });

    test('セミコロン後の呼び出しの引数位置を選ぶ', () => {
      const source = 'greet a; greet ¦';
      const index = 0;

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        activeParameter: index,
        signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
      });
    });
  });

  describe('コマンドの終了を越えて署名を持ち越さない場合', () => {
    test('改行後の別位置へ署名を持ち越さない', () => {
      const source = 'greet a\n¦';

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toBeNull();
    });

    test('セミコロン後の別コマンドへ署名を持ち越さない', () => {
      const source = 'greet a; print ¦';

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toBeNull();
    });

    test('パイプ後の別コマンドへ署名を持ち越さない', () => {
      const source = 'greet a | print ¦';

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toBeNull();
    });
  });

  describe('コマンドではない位置を選ぶ場合', () => {
    test('コメント内で署名を返さない', () => {
      const source = '# greet ¦';

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toBeNull();
    });

    test('通常の文字列内で署名を返さない', () => {
      const source = 'print "greet ¦"';

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toBeNull();
    });

    test('リダイレクト先で署名を返さない', () => {
      const source = 'greet a > ¦';

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toBeNull();
    });

    test('行末コメント内で署名を返さない', () => {
      const source = 'greet a # ¦';

      const { request } = fixture.prepare(source);

      const signature = zSignatureHelp(request);

      expect(signature).toBeNull();
    });
  });
});
