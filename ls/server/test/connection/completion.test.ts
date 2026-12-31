import { afterEach, describe, expect, test, vi } from 'vitest';
import type { CompletionItem } from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { zCompletion } from '../../src/connection/completion';
import { zCompletionResolve } from '../../src/connection/completionResolve';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import { zSignatureHelp } from '../../src/connection/signatureHelp';
import { Lexer } from '../../src/zshParser/lexer';
import { createProviderFixture } from './providerFixture';

const fixture = createProviderFixture();

afterEach(() => {
  vi.restoreAllMocks();
  fixture.cleanup();
});

// 引用符の有無にかかわらず、編集中の単語全体を同じ候補で置き換える。
function expectGreetReplacement(source: string): void {
  const result = zCompletion(fixture.prepare(source).request);

  expect(result).toHaveLength(1);
  expect(result?.[0]).toMatchObject({
    label: 'greet',
    textEdit: {
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: source.length - 1 },
      },
      newText: 'greet',
    },
  });
}

// コマンドを入力できる位置で、既知の関数を候補として提示する。
function expectGreetCandidate(source: string): void {
  const { request } = fixture.prepare(source);

  const completion = zCompletion(request);

  expect(completion).toContainEqual(expect.objectContaining({ label: 'greet' }));
}

// コマンドとして解釈しない場所には関数候補を提示しない。
function expectNoCandidates(source: string): void {
  const { request } = fixture.prepare(source);

  const completion = zCompletion(request);

  expect(completion).toEqual([]);
}

describe('zCompletion', () => {
  describe('編集中のコマンド名を置き換える場合', () => {
    test('引用のないコマンド名全体を置き換える', () => {
      expectGreetReplacement('gr¦eet');
    });

    test('二重引用されたコマンド名全体を置き換える', () => {
      expectGreetReplacement('"gr¦eet"');
    });

    test('単引用されたコマンド名全体を置き換える', () => {
      expectGreetReplacement("'gr¦eet'");
    });
  });
});

describe('zCompletion', () => {
  describe('コマンドを入力できる位置の場合', () => {
    test('空の文書のコマンド位置で補完する', () => {
      expectGreetCandidate('¦');
    });

    test('字下げの後のコマンド位置で補完する', () => {
      expectGreetCandidate('  ¦');
    });

    test('空行と字下げの後で補完する', () => {
      expectGreetCandidate('\n  ¦');
    });

    test('セミコロンの後の空位置で補完する', () => {
      expectGreetCandidate('print x; ¦');
    });

    test('パイプの後の空位置で補完する', () => {
      expectGreetCandidate('print x | ¦');
    });

    test('論理積の後の空位置で補完する', () => {
      expectGreetCandidate('true && ¦');
    });

    test('グループ冒頭の空位置で補完する', () => {
      expectGreetCandidate('{ ¦');
    });

    test('サブシェル冒頭の空位置で補完する', () => {
      expectGreetCandidate('( ¦');
    });

    test('ifの条件冒頭で補完する', () => {
      expectGreetCandidate('if ¦');
    });

    test('then節の冒頭で補完する', () => {
      expectGreetCandidate('if true; then ¦');
    });

    test('whileの条件冒頭で補完する', () => {
      expectGreetCandidate('while ¦');
    });

    test('for本体の冒頭で補完する', () => {
      expectGreetCandidate('for x in y; do ¦');
    });

    test('コマンド置換の冒頭で補完する', () => {
      expectGreetCandidate('print "$(¦)"');
    });

    test('コマンド置換内の空白後で補完する', () => {
      expectGreetCandidate('print "$(  ¦)"');
    });
  });
});

describe('zCompletion', () => {
  describe('関数候補を提示しない位置の場合', () => {
    test('通常の引数では関数候補を出さない', () => {
      expectNoCandidates('print gr¦');
    });

    test('文字列内では関数候補を出さない', () => {
      expectNoCandidates('print "gr¦"');
    });

    test('コメント内では関数候補を出さない', () => {
      expectNoCandidates('# gr¦');
    });

    test('リダイレクト先では関数候補を出さない', () => {
      expectNoCandidates('print > gr¦');
    });

    test('代入の値では関数候補を出さない', () => {
      expectNoCandidates('value=gr¦');
    });

    test('forの列挙値では関数候補を出さない', () => {
      expectNoCandidates('for x in gr¦; do :; done');
    });

    test('caseのパターンでは関数候補を出さない', () => {
      expectNoCandidates('case x in gr¦) :;; esac');
    });

    test('条件式では関数候補を出さない', () => {
      expectNoCandidates('[[ gr¦ ]]');
    });

    test('算術式では関数候補を出さない', () => {
      expectNoCandidates('(( gr¦ ))');
    });

    test('forのdoの位置では関数候補を出さない', () => {
      expectNoCandidates('for x in y\n ¦do :; done');
    });

    test('caseのパターン開始位置では関数候補を出さない', () => {
      expectNoCandidates('case x in\n ¦x) :;; esac');
    });

    test('builtin指定では関数候補を出さない', () => {
      expectNoCandidates('builtin gr¦');
    });

    test('command指定では関数候補を出さない', () => {
      expectNoCandidates('command gr¦');
    });

    test('ヒアドキュメント本文では関数候補を出さない', () => {
      expectNoCandidates('print <<END\ngr¦\nEND');
    });

    test('変数参照では関数候補を出さない', () => {
      expectNoCandidates('$gr¦');
    });

    test('コマンド置換の引数では関数候補を出さない', () => {
      expectNoCandidates('print "x$(print gr¦)"');
    });
  });
});

describe('zCompletion', () => {
  describe('挿入する文字列の構文を保持する場合', () => {
    test('複数行のcommand wordには不正なcompletion editを返さない', () => {
      const { request, document, definitionUri } = fixture.prepare('gr\\\ne¦et');

      expect(document.getText().split('\n')).toEqual(['gr\\', 'eet']);
      expect(request.params.position).toEqual({ line: 1, character: 1 });
      expect(zDefinition(request)?.uri).toBe(definitionUri);

      const completion = zCompletion(request);

      expect(completion).toEqual([]);
    });

    test('substitution内部のcommandを探索する', () => {
      const { request } = fixture.prepare('print "$(gr¦)"');

      const completion = zCompletion(request);

      expect(completion?.[0].label).toBe('greet');
    });

    test('静的な引用名を索引化し、挿入時に引用する', () => {
      const { request } = fixture.prepare('¦', "function 'hello world' 'if' { : }\n");

      const completion = zCompletion(request);

      expect(completion).toMatchObject([
        { label: 'hello world', textEdit: { newText: "'hello world'" } },
        { label: 'if', textEdit: { newText: "'if'" } },
      ]);
    });

    test('glob・引用符・modifier名はリテラルとして挿入する', () => {
      const quoted = `'a'\\''b'`;
      const { request } = fixture.prepare('¦', `function 'hello?' command ${quoted} { : }`);

      const completion = zCompletion(request);

      expect(completion).toMatchObject([
        { label: 'hello?', textEdit: { newText: "'hello?'" } },
        { label: 'command', textEdit: { newText: "'command'" } },
        { label: "a'b", textEdit: { newText: quoted } },
      ]);
    });
  });
});

describe('zCompletion', () => {
  describe('補完項目の詳細を解決する場合', () => {
    test('指定された定義の位置から現在の文書情報を解決し、入力項目を変更しない', () => {
      const definitions = '# First greeting\ngreet() { : }\n# Second greeting\ngreet() { : }\n';
      const { request, definitionUri } = fixture.prepare('gr¦', definitions);
      const item: CompletionItem = {
        label: 'greet',
        data: { uri: definitionUri, name: 'greet', offset: definitions.lastIndexOf('greet') },
      };

      const resolved = zCompletionResolve(item, { snapshot: request.snapshot });

      expect(item.documentation).toBeUndefined();
      expect(resolved.detail).toMatch(/:4$/);
      expect(resolved.documentation).toMatchObject({
        value: expect.stringContaining('Second greeting'),
      });
    });

    test('不正なURIは入力項目のまま返す', () => {
      const { request } = fixture.prepare('gr¦');
      const item = { label: 'greet', data: { uri: 1 } };

      const resolved = zCompletionResolve(item, { snapshot: request.snapshot });

      expect(resolved).toBe(item);
    });

    test('不正な参照先は文書の埋め込み解析を検索せず入力を返す', () => {
      const { request, definitionUri } = fixture.prepare('gr¦');
      const item = {
        label: 'greet',
        data: { uri: definitionUri, name: 'greet', offset: -1, local: true },
      };
      const programsFor = vi
        .fn<NonNullable<Parameters<typeof zCompletionResolve>[1]['programsFor']>>()
        .mockReturnValue([]);

      const resolved = zCompletionResolve(item, { snapshot: request.snapshot, programsFor });

      expect(resolved).toBe(item);
      expect(programsFor).not.toHaveBeenCalled();
    });
  });
});

describe('zCompletion', () => {
  describe('キャッシュ済みの解析結果を利用する場合', () => {
    test('要求処理は文書を再解析せず、同じsnapshotを参照する', () => {
      const { request, definitionUri } = fixture.prepare('gr¦eet value');
      const spy = vi.spyOn(Lexer, 'tokenize');

      const signatureRequest = {
        ...request,
        params: { ...request.params, position: { line: 0, character: 9 } },
      };
      const requestCount = 10;

      for (const _attempt of Array.from({ length: requestCount })) {
        const item = zCompletion(request)?.[0];

        const definition = zDefinition(request);

        expect(definition?.uri).toBe(definitionUri);
        const hover = zHover(request);

        expect(hover).not.toBeNull();
        expect(zSignatureHelp(signatureRequest)).toMatchObject({
          activeParameter: 0,
          signatures: [{ label: 'greet $1 [$2] $@ [two=] one=' }],
        });

        if (!item) {
          throw new Error('completion required');
        }

        expect(
          zCompletionResolve(item, { snapshot: request.snapshot }).documentation,
        ).toMatchObject({
          value: expect.stringContaining('Greeting'),
        });
      }

      expect(spy).not.toHaveBeenCalled();
    });

    test('未反映のversionには古いASTを返さない', () => {
      const { request, document } = fixture.prepare('gr¦eet');
      const changedDocument = TextDocument.create(document.uri, 'shellscript', 2, 'other');
      const changedRequest = {
        ...request,
        documents: new Map([[changedDocument.uri, changedDocument]]),
      };

      const hover = zHover(changedRequest);

      expect(hover).toBeNull();
      const definition = zDefinition(changedRequest);

      expect(definition).toBeNull();
      const completion = zCompletion(changedRequest);

      expect(completion).toEqual([]);
    });
  });
});
