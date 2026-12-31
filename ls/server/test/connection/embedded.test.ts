import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { zCompletion } from '../../src/connection/completion';
import { zCompletionResolve } from '../../src/connection/completionResolve';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import { zSignatureHelp } from '../../src/connection/signatureHelp';
import { literalWord } from '../../src/shellSemantics/literalWord';
import { Lexer } from '../../src/zshParser/lexer';
import { analyzeFixture } from '../support/analyzeFixture';
import { decodeCodeFixture } from '../support/decodeCodeFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { markedDocument } from '../support/markedDocument';
import { requireFirstCommand } from '../support/requireFirstCommand';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  vi.restoreAllMocks();
  temporaryDirectories.cleanup();
});

const definitions = [
  "# $code? [code | 'noop']: commands",
  'run_code() { : }',
  '# Greeting',
  '# $1: value',
  'greet() { : }',
  "function 'hello world' { : }",
  '',
].join('\n');

function prepareEmbeddedRequest(
  source: string,
  {
    location = 'project',
    extraDefinitions = [],
  }: {
    readonly location?: 'project' | 'outside';
    readonly extraDefinitions?: readonly string[];
  } = {},
) {
  const root = temporaryDirectories.create('z-code-provider-');
  const definitionUri = pathToFileURL(path.join(root, 'definition.zsh')).href;
  fs.writeFileSync(path.join(root, 'definition.zsh'), definitions + extraDefinitions.join('\n'));
  const sourceFile =
    location === 'outside'
      ? path.join(path.dirname(root), `${path.basename(root)}-outside.zsh`)
      : path.join(root, 'caller.zsh');
  const { document, offset } = markedDocument(source, pathToFileURL(sourceFile).href);
  const { snapshot, diagnostics } = analyzeFixture({ projectRoot: root, documents: [document] });
  const programsFor = (uri: string) => diagnostics.files.get(uri)?.codePrograms ?? [];

  const programs = programsFor(document.uri);

  const documents = new Map([[document.uri, document]]);
  const params = { textDocument: { uri: document.uri }, position: document.positionAt(offset) };

  return {
    request: { snapshot, programs, params, documents, showPrivateFunctions: true },
    document,
    definitionUri,
    programsFor,
  };
}

function completionByLabel(items: ReturnType<typeof zCompletion>, label: string) {
  return items?.find((item) => item.label === label);
}

/** 補完編集を実際に元文書へ適用し、引用の外側と復号されたコードを再解析する。 */
function insertedCommand(source: string) {
  const { request, document } = prepareEmbeddedRequest(source);
  const item = completionByLabel(zCompletion(request), 'hello world');

  if (!item?.textEdit || !('range' in item.textEdit)) {
    throw new Error('edit expected');
  }

  const edited = TextDocument.applyEdits(document, [item.textEdit]);
  const outer = hydrateFixture({ file: 'x', content: edited });
  const word = requireFirstCommand(outer.analysis.ast.syntax.body).syntax.arguments[0];
  const inner = hydrateFixture({ file: 'x', content: decodeCodeFixture(word).text });
  const command = requireFirstCommand(inner.analysis.ast.syntax.body);

  if (!command.syntax.commandName) {
    throw new Error('command expected');
  }

  return {
    lexerDiagnostics: outer.analysis.diagnostics.lexer,
    name: literalWord(command.syntax.commandName.word),
  };
}

/** 各階層で補完後の原文を再解析して、意図しない展開や字句診断がないことを確認する。 */
function decodeEditedLayer(source: string): string {
  const file = hydrateFixture({ file: 'x', content: source });

  expect(file.analysis.diagnostics.lexer).toEqual([]);
  const argument = requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0];

  return decodeCodeFixture(argument).text;
}

/** 二重に埋め込まれたコードに補完を適用し、特殊文字が展開に変化しないことを確かめる。 */
function expectNestedInsertion(name: string, declaration: string): void {
  const { request, document } = prepareEmbeddedRequest('run_code code="run_code code=\'¦\'"', {
    extraDefinitions: [`function ${declaration} { : }\n`],
  });
  const item = completionByLabel(zCompletion(request), name);

  if (!item?.textEdit || !('range' in item.textEdit)) {
    throw new Error(`edit expected: ${name}`);
  }

  const initial = TextDocument.applyEdits(document, [item.textEdit]);
  const text = decodeEditedLayer(decodeEditedLayer(initial));
  const file = hydrateFixture({ file: 'x', content: text });
  const word = requireFirstCommand(file.analysis.ast.syntax.body).syntax.commandName?.word;

  if (!word) {
    throw new Error('command expected');
  }

  expect(literalWord(word)).toBe(name);
}

// 引用や埋め込みの深さによらず、元文書のカーソル直前の部分語だけを置換する。
function expectEmbeddedReplacement(source: string): void {
  const { request, document, programsFor } = prepareEmbeddedRequest(source);
  const prefix = 'gr';
  const end = source.indexOf('¦');
  const start = end - prefix.length;

  const item = completionByLabel(zCompletion(request), 'greet');

  expect(item).toMatchObject({
    textEdit: {
      newText: 'greet',
      range: { start: document.positionAt(start), end: document.positionAt(end) },
    },
  });

  if (!item?.textEdit || !('range' in item.textEdit)) {
    throw new Error('edit expected');
  }

  expect(document.getText().slice(start, end)).toBe(prefix);
  const resolved = zCompletionResolve(item, { snapshot: request.snapshot, programsFor });

  expect(resolved.documentation).toMatchObject({ value: expect.stringContaining('Greeting') });
}

// 空のコード引数でも、カーソルがコードの開始位置なら候補を提示する。
function expectEmbeddedCandidate(source: string): void {
  const { request } = prepareEmbeddedRequest(source);

  const completion = zCompletion(request);

  expect(completion).toContainEqual(expect.objectContaining({ label: 'greet' }));
}

// 静的なコードとして確定できない位置では補完を行わない。
function expectNoCompletion(source: string): void {
  const { request } = prepareEmbeddedRequest(source);

  const completion = zCompletion(request);

  expect(completion).toEqual([]);
}

describe('zCompletion', () => {
  describe('元文書のコード内の単語を置換する場合', () => {
    test('単引用のコード内を元文書へ補完する', () => {
      expectEmbeddedReplacement("run_code code='gr¦'");
    });

    test('二重引用のコード内を元文書へ補完する', () => {
      expectEmbeddedReplacement('run_code code="gr¦"');
    });

    test('ANSI引用のコード内を元文書へ補完する', () => {
      expectEmbeddedReplacement("run_code code=$'gr¦'");
    });

    test('閉じていない単引用のコード内を補完する', () => {
      expectEmbeddedReplacement("run_code code='gr¦");
    });

    test('閉じていない二重引用のコード内を補完する', () => {
      expectEmbeddedReplacement('run_code code="gr¦');
    });

    test('閉じていないANSI引用のコード内を補完する', () => {
      expectEmbeddedReplacement("run_code code=$'gr¦");
    });

    test('引数全体を引用したコード内を補完する', () => {
      expectEmbeddedReplacement("run_code 'code=gr¦'");
    });

    test('入れ子のコード引数内を補完する', () => {
      expectEmbeddedReplacement('run_code code="run_code code=\'gr¦\'"');
    });

    test('日本語と絵文字を含む複数行のコード内を補完する', () => {
      expectEmbeddedReplacement("print 日本😀; run_code code='print value\ngr¦'");
    });
  });
});

describe('zCompletion', () => {
  describe('空のコードを入力する場合', () => {
    test('空のコード文字列から候補を返す', () => {
      expectEmbeddedCandidate("run_code code='¦'");
    });

    test('引用符を入力した直後から候補を返す', () => {
      expectEmbeddedCandidate("run_code code='¦");
    });
  });
});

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
  describe('コードとして解析しない位置の場合', () => {
    test('通常の文字列ではコード補完を行わない', () => {
      expectNoCompletion("print 'gr¦'");
    });

    test('許可値の途中ではコード補完を行わない', () => {
      expectNoCompletion("run_code code='no¦op'");
    });

    test('変数展開の途中ではコード補完を行わない', () => {
      expectNoCompletion('run_code code="$gr¦"');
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
    test('単引用の内部へ安全に挿入する', () => {
      const source = "run_code code='hello¦'";

      const result = insertedCommand(source);

      expect(result.lexerDiagnostics).toEqual([]);
      expect(result.name).toBe('hello world');
    });

    test('二重引用の内部へ安全に挿入する', () => {
      const source = 'run_code code="hello¦"';

      const result = insertedCommand(source);

      expect(result.lexerDiagnostics).toEqual([]);
      expect(result.name).toBe('hello world');
    });

    test('ANSI引用の内部へ安全に挿入する', () => {
      const source = "run_code code=$'hello¦'";

      const result = insertedCommand(source);

      expect(result.lexerDiagnostics).toEqual([]);
      expect(result.name).toBe('hello world');
    });

    test('引用と通常文字が連続する単語へ安全に挿入する', () => {
      const source = "run_code code='hel'lo¦";

      const result = insertedCommand(source);

      expect(result.lexerDiagnostics).toEqual([]);
      expect(result.name).toBe('hello world');
    });

    test('引用されていない単語へ安全に挿入する', () => {
      const source = 'run_code code=hello¦';

      const result = insertedCommand(source);

      expect(result.lexerDiagnostics).toEqual([]);
      expect(result.name).toBe('hello world');
    });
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
    test('単引用符を含む関数名をリテラルとして挿入する', () => {
      expectNestedInsertion("a'b", "'a'\\''b'");
    });

    test('二重引用符を含む関数名をリテラルとして挿入する', () => {
      expectNestedInsertion('a"b', "'a\"b'");
    });

    test('バックスラッシュを含む関数名をリテラルとして挿入する', () => {
      expectNestedInsertion('a\\b', "'a\\b'");
    });

    test('変数展開を含む関数名をリテラルとして挿入する', () => {
      expectNestedInsertion('$value', "'$value'");
    });

    test('コマンド置換を含む関数名をリテラルとして挿入する', () => {
      expectNestedInsertion('$(never-run)', "'$(never-run)'");
    });

    test('バッククォートを含む関数名をリテラルとして挿入する', () => {
      expectNestedInsertion('`never-run`', "'`never-run`'");
    });
  });
});
