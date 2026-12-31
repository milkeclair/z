import { describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { zCompletion } from '../../src/connection/completion';
import { zCompletionResolve } from '../../src/connection/completionResolve';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import { zSignatureHelp } from '../../src/connection/signatureHelp';
import { literalWord } from '../../src/shellSemantics/literalWord';
import { Lexer } from '../../src/zshParser/lexer';
import { decodeCodeFixture } from '../support/decodeCodeFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';
import { prepareEmbeddedRequest } from './embeddedRequest';

function completionByLabel(items: ReturnType<typeof zCompletion>, label: string) {
  return items?.find((item) => item.label === label);
}

function expectInsertion(input: string | { name: string; declaration: string }) {
  const custom = typeof input === 'string' ? undefined : input;
  const name = custom?.name ?? 'hello world';
  const source = typeof input === 'string' ? input : 'run_code code="run_code code=\'¦\'"';
  const { request, document } = prepareEmbeddedRequest(source, {
    extraDefinitions: custom ? [`function ${custom.declaration} { : }\n`] : [],
  });
  const item = completionByLabel(zCompletion(request), name);

  if (!item?.textEdit || !('range' in item.textEdit)) {
    throw new Error(`edit expected: ${name}`);
  }

  const edited = TextDocument.applyEdits(document, [item.textEdit]);
  const inner = decodeEditedLayer(edited);
  const text = custom ? decodeEditedLayer(inner) : inner;
  const file = hydrateFixture({ file: 'x', content: text });
  const word = requireFirstCommand(file.analysis.ast.syntax.body).syntax.commandName?.word;

  if (!word) {
    throw new Error('command expected');
  }

  expect(literalWord(word)).toBe(name);
}

/** 各階層で補完後の原文を再解析して、意図しない展開や字句診断がないことを確認する。 */
function decodeEditedLayer(source: string): string {
  const file = hydrateFixture({ file: 'x', content: source });

  expect(file.analysis.diagnostics.lexer).toEqual([]);
  const argument = requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0];

  return decodeCodeFixture(argument).text;
}

describe('zCompletion', () => {
  describe('コード内の定義情報を解決する場合', () => {
    test('コード内のhover・署名・定義を通常の関数へ接続する', () => {
      const { request, definitionUri } = prepareEmbeddedRequest("run_code code='gr¦eet value'");

      const hover = zHover(request);

      expect(hover).toMatchObject({
        contents: { value: expect.stringContaining('Greeting') },
      });
      const definition = zDefinition(request);

      expect(definition?.uri).toBe(definitionUri);
      const { request: request2 } = prepareEmbeddedRequest("run_code code='greet ¦'");

      const signature = zSignatureHelp(request2);

      expect(signature).toMatchObject({
        signatures: [{ label: 'greet $1' }],
        activeParameter: 0,
      });
    });

    test('内側の定義を補完・解決し、元の文字列位置へ定義ジャンプする', () => {
      const source = "run_code code='inner() { : }; in¦ner'";
      const { request, document } = prepareEmbeddedRequest(source);

      const completion = zCompletion(request);

      expect(completion).toContainEqual(expect.objectContaining({ label: 'inner' }));
      const definition = zDefinition(request);

      expect(definition).toMatchObject({
        uri: document.uri,
        range: { start: { line: 0, character: source.indexOf('inner') } },
      });
      const { request: request2 } = prepareEmbeddedRequest(
        `${source.replace('in¦ner', 'inner')}\nin¦ner`,
      );

      const definition2 = zDefinition(request2);

      expect(definition2).toBeNull();
    });
  });
});

describe('zCompletion', () => {
  describe('解析済みの埋め込みASTを参照する場合', () => {
    test('編集中の要求で同じ埋め込みASTを再利用する', () => {
      const { request } = prepareEmbeddedRequest("run_code code='gr¦eet value'");
      const spy = vi.spyOn(Lexer, 'tokenize');

      const requestCount = 5;

      for (const _attempt of Array.from({ length: requestCount })) {
        zCompletion(request);
        zHover(request);
        zDefinition(request);
        zSignatureHelp(request);
      }

      expect(spy).not.toHaveBeenCalled();
    });
  });
});

describe('zCompletion', () => {
  describe('引用形式に合わせて補完テキストを挿入する場合', () => {
    test('単引用の内部へ安全に挿入する', () => expectInsertion("run_code code='hello¦'"));

    test('二重引用の内部へ安全に挿入する', () => expectInsertion('run_code code="hello¦"'));

    test('ANSI引用の内部へ安全に挿入する', () => expectInsertion("run_code code=$'hello¦'"));

    test('引用と通常文字が連続する単語へ安全に挿入する', () =>
      expectInsertion("run_code code='hel'lo¦"));

    test('引用されていない単語へ安全に挿入する', () => expectInsertion('run_code code=hello¦'));
  });
});

describe('zCompletion', () => {
  describe('内側と外側のコードを保持する場合', () => {
    test('workspace外の文書にある定義を、そのコード内だけで解決する', () => {
      const { request, document, programsFor } = prepareEmbeddedRequest(
        "outside_only() { : }; run_code code='out¦side_only'",
        { location: 'outside' },
      );

      expect(request.snapshot.targets.has('outside_only')).toBe(false);
      const item = completionByLabel(zCompletion(request), 'outside_only');

      expect(item).toBeDefined();
      const definition = zDefinition(request);

      expect(definition?.uri).toBe(document.uri);

      if (!item) {
        throw new Error('outside completion required');
      }

      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toBeDefined();
    });

    test('物理的に複数行になる補完編集やカーソルを含まない範囲を返さない', () => {
      const { request } = prepareEmbeddedRequest(`run_code code="gr\\\nee¦t"`);

      const completion = zCompletion(request);

      expect(completion).toEqual([]);
      const { request: request2 } = prepareEmbeddedRequest("run_code code='gr''¦'");

      const completion2 = zCompletion(request2);

      expect(completion2).toEqual([]);
    });
  });
});

describe('zCompletion', () => {
  describe('複数段の引用で特殊文字を実行可能な展開にしない場合', () => {
    test('単引用符を含む関数名をリテラルとして挿入する', () =>
      expectInsertion({
        name: "a'b",
        declaration: "'a'\\''b'",
      }));

    test('二重引用符を含む関数名をリテラルとして挿入する', () =>
      expectInsertion({
        name: 'a"b',
        declaration: "'a\"b'",
      }));

    test('バックスラッシュを含む関数名をリテラルとして挿入する', () =>
      expectInsertion({
        name: 'a\\b',
        declaration: "'a\\b'",
      }));

    test('変数展開を含む関数名をリテラルとして挿入する', () =>
      expectInsertion({
        name: '$value',
        declaration: "'$value'",
      }));

    test('コマンド置換を含む関数名をリテラルとして挿入する', () =>
      expectInsertion({
        name: '$(never-run)',
        declaration: "'$(never-run)'",
      }));

    test('バッククォートを含む関数名をリテラルとして挿入する', () =>
      expectInsertion({
        name: '`never-run`',
        declaration: "'`never-run`'",
      }));
  });
});
