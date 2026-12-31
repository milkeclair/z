import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { codeEditPlan } from '../../src/embeddedSource/edit';
import { flattenSourceMap } from '../../src/embeddedSource/sourceMap';
import { CompletionFixture } from '../server/completionFixture';
import { providerSession } from '../server/providerSession';
import { codeDefinitions } from '../support/codeDefinitions';
import { decodeCodeFixture } from '../support/decodeCodeFixture';
import { hydrateFixture } from '../support/hydrateFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

function prepare(content: string) {
  const file = hydrateFixture({ file: 'x', content });
  const word = requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0];
  const literal = decodeCodeFixture(word);

  const document = TextDocument.create('file:///code.zsh', 'shellscript', 1, literal.text);
  const lineStarts = Array.from(Array.from({ length: document.lineCount }).keys(), (line) =>
    document.offsetAt({ line, character: 0 }),
  );
  const map = flattenSourceMap({ word, literal });

  return codeEditPlan(
    {
      word,
      decoded: { literal, prefix: 'code=', lineStarts },
      positions: { root: map, local: map },
    },
    {
      start: { offset: 0, ...document.positionAt(0) },
      end: { offset: literal.text.length, ...document.positionAt(literal.text.length) },
    },
  );
}

describe('codeEditPlan', () => {
  describe('同じ位置に対して候補を挿入する場合', () => {
    test('元の範囲を確定して引用符を含む候補の挿入方法を再利用する', () => {
      const content = "run code='gr'";
      const plan = prepare(content);

      expect(content.slice(plan.range.start.offset, plan.range.end.offset)).toBe('gr');
      expect(plan.insert('greet')).toBe('greet');
      expect(plan.insert("hello'world")).toBe("hello'\\''world");
      expect(plan.insert('another')).toBe('another');
    });

    test('引用方式をまたぐ範囲では同じ単語の範囲に候補ごとの全体の引用を生成する', () => {
      const content = "run code='gr'e";
      const plan = prepare(content);

      expect(content.slice(plan.range.start.offset, plan.range.end.offset)).toBe("code='gr'e");
      expect(plan.insert('greet')).toBe("'code=greet'");
      expect(plan.insert("a'b")).toBe("'code=a'\\''b'");
    });
  });
});

const open = providerSession(codeDefinitions);

// 引用や埋め込みの深さによらず、元文書のカーソル直前の部分語だけを置換する。
async function expectEmbeddedReplacement(source: string): Promise<void> {
  const { completion, document } = await open(source);
  const prefix = 'gr';
  const end = source.indexOf('¦');
  const start = end - prefix.length;

  const item = CompletionFixture.atLabel(await completion.items(), 'greet');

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
  const resolved = await completion.resolve(item);

  expect(resolved.documentation).toMatchObject({ value: expect.stringContaining('Greeting') });
}

// 空のコード引数でも、カーソルがコードの開始位置なら候補を提示する。
async function expectEmbeddedCandidate(source: string): Promise<void> {
  const request = await open(source);

  const completion = await request.completion.items();

  expect(completion).toContainEqual(expect.objectContaining({ label: 'greet' }));
}

// 静的なコードとして確定できない位置では補完を行わない。
async function expectNoCompletion(source: string): Promise<void> {
  const request = await open(source);

  const completion = await request.completion.items();

  expect(completion).toEqual([]);
}

describe('zCompletion', () => {
  describe('元文書のコード内の単語を置換する場合', () => {
    test('単引用のコード内を元文書へ補完する', () =>
      expectEmbeddedReplacement("run_code code='gr¦'"));

    test('二重引用のコード内を元文書へ補完する', () =>
      expectEmbeddedReplacement('run_code code="gr¦"'));

    test('ANSI引用のコード内を元文書へ補完する', () =>
      expectEmbeddedReplacement("run_code code=$'gr¦'"));

    test('閉じていない単引用のコード内を補完する', () =>
      expectEmbeddedReplacement("run_code code='gr¦"));

    test('閉じていない二重引用のコード内を補完する', () =>
      expectEmbeddedReplacement('run_code code="gr¦'));

    test('閉じていないANSI引用のコード内を補完する', () =>
      expectEmbeddedReplacement("run_code code=$'gr¦"));

    test('引数全体を引用したコード内を補完する', () =>
      expectEmbeddedReplacement("run_code 'code=gr¦'"));

    test('入れ子のコード引数内を補完する', () =>
      expectEmbeddedReplacement('run_code code="run_code code=\'gr¦\'"'));

    test('日本語と絵文字を含む複数行のコード内を補完する', () =>
      expectEmbeddedReplacement("print 日本😀; run_code code='print value\ngr¦'"));
  });
});

describe('zCompletion', () => {
  describe('空のコードを入力する場合', () => {
    test('空のコード文字列から候補を返す', () => expectEmbeddedCandidate("run_code code='¦'"));

    test('引用符を入力した直後から候補を返す', () => expectEmbeddedCandidate("run_code code='¦"));
  });
});

describe('zCompletion', () => {
  describe('コードとして解析しない位置の場合', () => {
    test('通常の文字列ではコード補完を行わない', () => expectNoCompletion("print 'gr¦'"));

    test('許可値の途中ではコード補完を行わない', () => expectNoCompletion("run_code code='no¦op'"));

    test('変数展開の途中ではコード補完を行わない', () =>
      expectNoCompletion('run_code code="$gr¦"'));
  });
});
