import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { commandInsertion } from '../../src/connection/ast/word';
import { zCompletion } from '../../src/connection/completion';
import { zCompletionResolve } from '../../src/connection/completionResolve';
import { zDefinition } from '../../src/connection/definition';
import { zHover } from '../../src/connection/hover';
import { zSignatureHelp } from '../../src/connection/signatureHelp';
import { refreshDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { emptyShellEnvironment } from '../../src/diagnostics/shellEnvironment';
import { decodeLiteral, literalValue } from '../../src/embeddedSource/literal';
import { refreshFunctionSnapshot } from '../../src/refreshFunctions/main';
import { literalWord } from '../../src/shellSemantics/literalWord';
import { numberRange } from '../../src/util/numberRange';
import { Lexer } from '../../src/zshParser/lexer';
import { hydrateFixture } from '../support/hydrateFixture';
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
  const offset = source.indexOf('¦');

  if (offset < 0) {
    throw new Error('cursor required');
  }

  const sourceFile =
    location === 'outside'
      ? path.join(path.dirname(root), `${path.basename(root)}-outside.zsh`)
      : path.join(root, 'caller.zsh');
  const document = TextDocument.create(
    pathToFileURL(sourceFile).href,
    'shellscript',
    1,
    source.replace('¦', ''),
  );
  const snapshot = refreshFunctionSnapshot({ projectRoot: root, documents: [document] });
  const diagnostics = refreshDiagnosticSnapshot({ snapshot, environment: emptyShellEnvironment() });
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
  const word = requireFirstCommand(outer.analysis.ast).syntax.arguments[0];
  const decoded = decodeLiteral(word);

  if (!decoded) {
    throw new Error('literal expected');
  }

  const inner = hydrateFixture({ file: 'x', content: literalValue(decoded, 'code='.length).text });
  const command = requireFirstCommand(inner.analysis.ast);

  if (!command.syntax.commandName) {
    throw new Error('command expected');
  }

  return {
    lexerDiagnostics: outer.analysis.diagnostics.lexer,
    name: literalWord(command.syntax.commandName.word),
  };
}

describe('zCompletion', () => {
  describe('コード引数内を編集する場合', () => {
    test('単引用のコード内を元文書へ補完する', () => {
      const source = "run_code code='gr¦'";

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('二重引用のコード内を元文書へ補完する', () => {
      const source = 'run_code code="gr¦"';

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('ANSI引用のコード内を元文書へ補完する', () => {
      const source = "run_code code=$'gr¦'";

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('閉じていない単引用のコード内を補完する', () => {
      const source = "run_code code='gr¦";

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('閉じていない二重引用のコード内を補完する', () => {
      const source = 'run_code code="gr¦';

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('閉じていないANSI引用のコード内を補完する', () => {
      const source = "run_code code=$'gr¦";

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('引数全体を引用したコード内を補完する', () => {
      const source = "run_code 'code=gr¦'";

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('入れ子のコード引数内を補完する', () => {
      const source = 'run_code code="run_code code=\'gr¦\'"';

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('日本語と絵文字を含む複数行のコード内を補完する', () => {
      const source = "print 日本😀; run_code code='print value\ngr¦'";

      const { request, document, programsFor } = prepareEmbeddedRequest(source);
      const item = completionByLabel(zCompletion(request), 'greet');

      expect(item).toMatchObject({ textEdit: { newText: 'greet' } });

      if (!item?.textEdit || !('range' in item.textEdit)) {
        throw new Error('edit expected');
      }

      const start = document.offsetAt(item.textEdit.range.start);
      const end = document.offsetAt(item.textEdit.range.end);

      expect(document.getText().slice(start, end)).toBe('gr');
      expect(
        zCompletionResolve(item, { snapshot: request.snapshot, programsFor }).documentation,
      ).toMatchObject({
        value: expect.stringContaining('Greeting'),
      });
    });

    test('空のコード文字列から候補を返す', () => {
      const source = "run_code code='¦'";

      const { request } = prepareEmbeddedRequest(source);

      const completion = zCompletion(request);

      expect(completion).toContainEqual(expect.objectContaining({ label: 'greet' }));
    });

    test('引用符を入力した直後から候補を返す', () => {
      const source = "run_code code='¦";

      const { request } = prepareEmbeddedRequest(source);

      const completion = zCompletion(request);

      expect(completion).toContainEqual(expect.objectContaining({ label: 'greet' }));
    });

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

    test('通常の文字列ではコード補完を行わない', () => {
      const source = "print 'gr¦'";

      const { request } = prepareEmbeddedRequest(source);

      const completion = zCompletion(request);

      expect(completion).toEqual([]);
    });

    test('許可値の途中ではコード補完を行わない', () => {
      const source = "run_code code='no¦op'";

      const { request } = prepareEmbeddedRequest(source);

      const completion = zCompletion(request);

      expect(completion).toEqual([]);
    });

    test('変数展開の途中ではコード補完を行わない', () => {
      const source = 'run_code code="$gr¦"';

      const { request } = prepareEmbeddedRequest(source);

      const completion = zCompletion(request);

      expect(completion).toEqual([]);
    });

    test('編集中の要求で同じ埋め込みASTを再利用する', () => {
      const { request } = prepareEmbeddedRequest("run_code code='gr¦eet value'");
      const spy = vi.spyOn(Lexer, 'tokenize');

      for (const _attempt of numberRange({ start: 0, end: 5 })) {
        zCompletion(request);
        zHover(request);
        zDefinition(request);
        zSignatureHelp(request);
      }

      expect(spy).not.toHaveBeenCalled();
    });
  });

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

    test('複数段の引用でも特殊文字を実行可能な展開へ変えず挿入する', () => {
      const names = ["a'b", 'a"b', 'a\\b', '$value', '$(never-run)', `\`never-run\``];

      for (const name of names) {
        const extra = [`function ${commandInsertion(name)} { : }\n`];
        const { request, document } = prepareEmbeddedRequest(
          'run_code code="run_code code=\'¦\'"',
          { extraDefinitions: extra },
        );
        const item = completionByLabel(zCompletion(request), name);

        if (!item?.textEdit || !('range' in item.textEdit)) {
          throw new Error(`edit expected: ${name}`);
        }

        const initial = TextDocument.applyEdits(document, [item.textEdit]);
        const text = numberRange({ start: 0, end: 2 }).reduce((previous) => {
          const file = hydrateFixture({ file: 'x', content: previous });

          expect(file.analysis.diagnostics.lexer).toEqual([]);
          const argument = requireFirstCommand(file.analysis.ast).syntax.arguments[0];
          const decoded = decodeLiteral(argument);

          if (!decoded) {
            throw new Error(`outer expansion introduced: ${name}`);
          }

          return literalValue(decoded, 5).text;
        }, initial);
        const file = hydrateFixture({ file: 'x', content: text });
        const word = requireFirstCommand(file.analysis.ast).syntax.commandName?.word;

        if (!word) {
          throw new Error('command expected');
        }

        expect(literalWord(word)).toBe(name);
      }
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
