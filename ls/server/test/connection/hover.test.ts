import { afterEach, describe, expect, test, vi } from 'vitest';
import { zCompletion } from '../../src/connection/completion';
import { zCompletionResolve } from '../../src/connection/completionResolve';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import { zSignatureHelp } from '../../src/connection/signatureHelp';
import { createProviderFixture } from './providerFixture';

const fixture = createProviderFixture();

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanup();
});

// 同じ関数名の表記が異なっても、説明と定義位置は同じである。
function expectGreetTarget(source: string): void {
  const { request, definitionUri } = fixture.prepare(source);

  const hover = zHover(request);

  expect(hover).toMatchObject({
    contents: { value: expect.stringContaining('Greeting') },
  });
  const definition = zDefinition(request);

  expect(definition).toEqual({
    uri: definitionUri,
    range: {
      start: { line: 6, character: 11 },
      end: { line: 6, character: 16 },
    },
  });
}

// 関数として解釈しない同名の文字列からは、定義にも説明にも到達しない。
function expectNoTarget(source: string): void {
  const { request } = fixture.prepare(source);

  const definition = zDefinition(request);
  const hover = zHover(request);

  expect(definition).toBeNull();
  expect(hover).toBeNull();
}

// 値の引用や展開によらず、確定した名前に対応する引数の説明を返す。
function expectOptionHover(source: string): void {
  const { request } = fixture.prepare(source);

  const hover = zHover(request);

  expect(hover).toMatchObject({
    contents: { value: expect.stringContaining('option two') },
  });
}

// 同じ位置パラメータの説明は、関数内で確定した別名にだけ引き継ぐ。
function expectLocalHover(body: string, expected: string | null): void {
  const { request } = fixture.prepare(`# $1: local first\nowner() { ${body} }\n`);

  const hover = zHover(request);

  if (expected === null) {
    expect(hover).toBeNull();
  } else {
    expect(hover).toMatchObject({
      contents: { value: expect.stringContaining(expected) },
    });
  }
}

describe('zHover', () => {
  describe('関数名の表記が異なる場合', () => {
    test('通常の関数呼び出しの定義と説明を返す', () => {
      expectGreetTarget('gr¦eet x');
    });

    test('引用された関数呼び出しの定義と説明を返す', () => {
      expectGreetTarget('"gr¦eet" x');
    });

    test('エスケープされた関数呼び出しの定義と説明を返す', () => {
      expectGreetTarget('gr\\¦eet x');
    });
  });
});

describe('zHover', () => {
  describe('置換やexec経由で関数を呼び出す場合', () => {
    test('置換内の関数呼び出しの定義と説明を返す', () => {
      expectGreetTarget('print "$(gr¦eet x)"');
    });

    test('execで呼び出す関数の定義と説明を返す', () => {
      expectGreetTarget('exec gr¦eet x');
    });
  });
});

describe('zHover', () => {
  describe('引数・文字列・コメントに同名テキストがある場合', () => {
    test('引数の同名テキストから定義へ移動しない', () => {
      expectNoTarget('print gr¦eet');
    });

    test('文字列の同名テキストから定義へ移動しない', () => {
      expectNoTarget('print "gr¦eet"');
    });

    test('コメントの同名テキストから定義へ移動しない', () => {
      expectNoTarget('# gr¦eet');
    });
  });
});

describe('zHover', () => {
  describe('リダイレクトやヒアドキュメントに同名テキストがある場合', () => {
    test('リダイレクト先の同名テキストから定義へ移動しない', () => {
      expectNoTarget('print > gr¦eet');
    });

    test('ヒアドキュメント内の同名テキストから定義へ移動しない', () => {
      expectNoTarget('print <<END\ngr¦eet\nEND');
    });
  });
});

describe('zHover', () => {
  describe('条件式・算術式や代入・変数参照の場合', () => {
    test('条件式の同名テキストから定義へ移動しない', () => {
      expectNoTarget('[[ gr¦eet ]]');
    });

    test('算術式の同名テキストから定義へ移動しない', () => {
      expectNoTarget('(( gr¦eet ))');
    });

    test('代入値の同名テキストから定義へ移動しない', () => {
      expectNoTarget('value=gr¦eet');
    });

    test('変数の同名テキストから定義へ移動しない', () => {
      expectNoTarget('$gr¦eet');
    });
  });
});

describe('zHover', () => {
  describe('commandとbuiltinで関数の検索を制限する場合', () => {
    test('command指定の同名テキストから定義へ移動しない', () => {
      expectNoTarget('command gr¦eet');
    });

    test('builtin指定の同名テキストから定義へ移動しない', () => {
      expectNoTarget('builtin gr¦eet');
    });
  });
});

describe('zHover', () => {
  describe('同名の定義や複数の定義名から選ぶ場合', () => {
    test('複数名の定義から選択した名前そのものへ移動する', () => {
      const { request } = fixture.prepare('# Multi\nfunction first sec¦ond { : }\n', '');

      const definition = zDefinition(request);

      expect(definition).toMatchObject({
        range: {
          start: { line: 1, character: 15 },
          end: { line: 1, character: 21 },
        },
      });
    });

    test('同一ファイルの直前の再定義を優先する', () => {
      const { request, document } = fixture.prepare('# Local\ngreet() { : }\ngr¦eet\n');

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('Local') },
      });
      const definition = zDefinition(request);

      expect(definition?.uri).toBe(document.uri);
      const item = zCompletion(request)?.[0];

      if (!item) {
        throw new Error('local completion required');
      }

      expect(zCompletionResolve(item, { snapshot: request.snapshot }).documentation).toMatchObject({
        value: expect.stringContaining('Local'),
      });
    });
  });
});

describe('zHover', () => {
  describe('位置引数や可変長引数を参照する場合', () => {
    test('restのアスタリスクを表示し、引数がなければsignatureを返さない', () => {
      const { request } = fixture.prepare('helper x ¦', '# $*: all arguments\nhelper() { : }\n');

      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({ signatures: [{ label: 'helper $*' }] });
      const { request: request2 } = fixture.prepare('helper ¦', 'helper() { : }');

      const signature2 = zSignatureHelp(request2);

      expect(signature2).toBeNull();
    });

    test('残りの引数自身の説明とコード型を表示する', () => {
      const { request } = fixture.prepare(
        'helper val¦ue',
        '# $@? [code]: 続きのコマンド\nhelper() { : }\n',
      );

      const hover = zHover(request);

      expect(hover).toMatchObject({ contents: { value: '`helper $@ [code]`\n\n続きのコマンド' } });
    });

    test('呼び出し引数の説明を返す', () => {
      const { request } = fixture.prepare('greet "hello ¦world"');

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('first') },
      });
    });

    test('直接の位置パラメータへ説明を返す', () => {
      expectLocalHover('print "$¦1"', 'local first');
    });
  });
});

describe('zHover', () => {
  describe('引用された名前付き引数を参照する場合', () => {
    test('二重引用された名前付き引数の説明を返す', () => {
      expectOptionHover('greet "two=val¦ue"');
    });

    test('動的な値を持つ名前付き引数の説明を返す', () => {
      expectOptionHover('greet "two=$val¦ue"');
    });

    test('単引用された名前付き引数の説明を返す', () => {
      expectOptionHover("greet 'two=val¦ue'");
    });

    test('前の名前付き引数を数えず説明を選ぶ', () => {
      expectOptionHover('greet "one=value" "two=val¦ue"');
    });
  });
});

describe('zHover', () => {
  describe('別名が元の位置パラメータを指す場合', () => {
    test('ローカル変数の別名へ説明を返す', () => {
      expectLocalHover('local value="$1"; print "$val¦ue"', 'local first');
    });

    test('波括弧から初期化した別名へ説明を返す', () => {
      expectLocalHover(`local value=\${1}; print "$val¦ue"`, 'local first');
    });

    test('別名の波括弧参照へ説明を返す', () => {
      expectLocalHover(`local value=$1; print "\${val¦ue}"`, 'local first');
    });
  });
});

describe('zHover', () => {
  describe('行継続を含む引数の別名を参照する場合', () => {
    test('行継続の後にある位置引数を別名へ引き継ぐ', () => {
      expectLocalHover('local value="$\\\n1"; print "$val¦ue"', 'local first');
    });

    test('波括弧内の変数名の行継続を越えて別名を読む', () => {
      expectLocalHover(`local value=$1; print "\${val\\\n¦ue}"`, 'local first');
    });
  });
});

describe('zHover', () => {
  describe('代入が別名として有効ではない場合', () => {
    test('再代入された別名へ引数説明を引き継がない', () => {
      expectLocalHover('local value=$1; value=literal; print "$val¦ue"', null);
    });

    test('別の分岐の代入を別名として扱わない', () => {
      expectLocalHover('if true; then local value=$1; fi; print "$val¦ue"', null);
    });

    test('入れ子の関数の代入を別名として扱わない', () => {
      expectLocalHover('nested() { local value=$1 }; print "$val¦ue"', null);
    });

    test('パラメータに接尾辞がある代入を別名として扱わない', () => {
      expectLocalHover('local value=$1suffix; print "$val¦ue"', null);
    });
  });
});

describe('zHover', () => {
  describe('名前付き引数の別名を解決する場合', () => {
    test('named hashから取得した変数に引数の説明を表示する', () => {
      const body = 'local value=$args[option]; print "$val¦ue"';
      const { request } = fixture.prepare(`# $option: option docs\nowner() { ${body} }\n`);

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('option docs') },
      });
    });

    test('z.arg.named直後のREPLYから取得した変数に引数の説明を表示する', () => {
      const body = 'z.arg.named option "$@" && local value=$REPLY; print "$val¦ue"';
      const { request } = fixture.prepare(`# $option: option docs\nowner() { ${body} }\n`);

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('option docs') },
      });
    });
  });
});

describe('zHover', () => {
  describe('型アノテーションを表示する場合', () => {
    const codeDefinition =
      "# $behavior? [code | 'call_original']: commands to execute\nrun_code() { : }\n";

    test('関数hoverと補完説明へ型と許可値を残す', () => {
      const { request } = fixture.prepare('run_c¦ode', codeDefinition);

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining("$behavior? [code | 'call_original']:") },
      });
      const item = zCompletion(request)?.[0];

      if (!item) {
        throw new Error('completion required');
      }

      expect(zCompletionResolve(item, { snapshot: request.snapshot }).documentation).toMatchObject({
        value: expect.stringContaining("$behavior? [code | 'call_original']:"),
      });
    });

    test('引数hoverと署名にも同じ型と許可値を表示する', () => {
      const { request } = fixture.prepare('run_code behavior=call_ori¦ginal', codeDefinition);

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining("[code | 'call_original']") },
      });
      const signature = zSignatureHelp(request);

      expect(signature).toMatchObject({
        signatures: [
          {
            label: "run_code [behavior= [code | 'call_original']]",
            parameters: [{ label: "behavior= [code | 'call_original']" }],
          },
        ],
      });
    });

    test('位置引数と可変長引数のcode型も表示する', () => {
      const { request } = fixture.prepare(
        'run_c¦ode',
        "# $1 [code]: command\n# $@ [code | 'noop']: remaining commands\nrun_code() { : }\n",
      );

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('$1 [code]:') },
      });
      const hover2 = zHover(request);

      expect(hover2).toMatchObject({
        contents: { value: expect.stringContaining("$@ [code | 'noop']:") },
      });
    });
  });
});
