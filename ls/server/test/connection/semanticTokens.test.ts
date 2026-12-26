import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { zSemanticTokens } from '../../src/connection/semanticTokens';
import { codeTokenTypes } from '../../src/protocol/semanticTokenTypes';
import { analyzeFixture } from '../support/analyzeFixture';
import { createTemporaryDirectories } from '../support/tempDirectories';

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
  temporaryDirectories.cleanup();
});

function coloringInput(content: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z-code-colors-'));
  temporaryDirectories.track(root);
  fs.writeFileSync(
    path.join(root, 'definition.zsh'),
    "# $code [code | 'noop']: commands\nrun_code() { : }\n",
  );
  const document = TextDocument.create(
    pathToFileURL(path.join(root, 'caller.zsh')).href,
    'shellscript',
    1,
    content,
  );
  const { diagnostics } = analyzeFixture({ projectRoot: root, documents: [document] });
  const programs = diagnostics.files.get(document.uri)?.codePrograms ?? [];

  return { document, programs };
}

const SEMANTIC_TOKEN_WIDTH = 5;

function tokens(content: string) {
  const input = coloringInput(content);
  const result = zSemanticTokens(input);
  const { document } = input;

  type Decoded = {
    readonly text: string;
    readonly type: string;
    readonly line: number;
    readonly start: number;
    readonly end: number;
  };

  // LSPの符号化結果を独立して読む。途中で切れたトークンを許容しない。
  expect(result.data.length % SEMANTIC_TOKEN_WIDTH).toBe(0);
  const starts = result.data.keys().filter((offset) => offset % SEMANTIC_TOKEN_WIDTH === 0);

  return starts.reduce<{
    readonly line: number;
    readonly character: number;
    readonly tokens: readonly Decoded[];
  }>(
    (previous, index) => {
      const [lineDelta, characterDelta, length, tokenType] = result.data.slice(
        index,
        index + SEMANTIC_TOKEN_WIDTH,
      );
      const line = previous.line + lineDelta;
      const character = lineDelta ? characterDelta : previous.character + characterDelta;
      const last = previous.tokens.at(-1);

      expect(length).toBeGreaterThan(0);

      if (last?.line === line) {
        expect(character).toBeGreaterThanOrEqual(last.end);
      }

      return {
        line,
        character,
        tokens: previous.tokens.concat({
          text: document.getText({
            start: { line, character },
            end: { line, character: character + length },
          }),
          type: codeTokenTypes[tokenType],
          line,
          start: character,
          end: character + length,
        }),
      };
    },
    { line: 0, character: 0, tokens: [] },
  ).tokens;
}

describe('zSemanticTokens', () => {
  describe('コード引数を色分けする場合', () => {
    test('コード内の構文要素を分類し、外側の文字列には適用しない', () => {
      const result = tokens('run_code code=\'if true; then greet "$value" 123; # example\nfi\'\n');

      expect(result).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ text: 'if', type: 'keyword' }),
          expect.objectContaining({ text: 'greet', type: 'function' }),
          expect.objectContaining({ text: '$value', type: 'variable' }),
          expect.objectContaining({ text: '123', type: 'number' }),
          expect.objectContaining({ text: '# example', type: 'comment' }),
        ]),
      );
      expect(result).not.toContainEqual(
        expect.objectContaining({ text: expect.stringContaining('run_code') }),
      );
      expect(result).not.toContainEqual(
        expect.objectContaining({ text: expect.stringContaining('code=') }),
      );
    });

    test('通常の引数にある予約語風の文字列をキーワードにしない', () => {
      expect(tokens("run_code code='print if'\n")).toEqual(
        expect.arrayContaining([expect.objectContaining({ text: 'if', type: 'parameter' })]),
      );
    });

    test('CRLF・日本語・入れ子・ANSI escapeでも物理的なUTF-16位置へ返す', () => {
      const source = 'print 日本😀;\r\nrun_code code="run_code code=\'greet value\'"\r\n';
      const result = tokens(source);
      expect(result).toContainEqual(
        expect.objectContaining({
          text: 'greet',
          type: 'function',
          line: 1,
          start: source.split('\r\n')[1].indexOf('greet'),
        }),
      );
      expect(tokens(`${String.raw`run_code code=$'\x67reet value'`}\n`)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ text: String.raw`\x67reet`, type: 'function' }),
        ]),
      );
    });
  });

  describe('同じ解析結果から複数の応答を生成する場合', () => {
    test('応答の配列を変更しても次の色分け結果に影響しない', () => {
      const input = coloringInput("run_code code='greet value'\n");
      const first = zSemanticTokens(input);
      const expected = [...first.data];
      first.data.length = 0;

      const next = zSemanticTokens(input);

      expect(expected.length).toBeGreaterThan(0);
      expect(next.data).toEqual(expected);
      expect(next.data).not.toBe(first.data);
    });
  });

  describe('コードとして解釈しない引数の場合', () => {
    test('型指定のない文字列を色分け対象にしない', () => {
      const source = "print 'greet'\n";

      expect(tokens(source)).toEqual([]);
    });

    test('許可値を色分け対象にしない', () => {
      const source = "run_code code='noop'\n";

      expect(tokens(source)).toEqual([]);
    });

    test('動的な文字列を色分け対象にしない', () => {
      const source = 'run_code code="$value"\n';

      expect(tokens(source)).toEqual([]);
    });
  });

  describe('解析量の上限を守る場合', () => {
    test('深いコマンド置換でも色分けを有界に返す', () => {
      const nestingDepth = 1000;
      const code = `${'print "$('.repeat(nestingDepth)}greet value${')"'.repeat(nestingDepth)}`;
      const result = tokens(`run_code code='${code}'\n`);

      expect(result.length).toBeGreaterThan(0);
      expect(result.length).toBeLessThan(code.length);
    });

    test('大量の物理行にまたがる文字列でも出力token数を抑える', () => {
      const lineCount = 50000;
      const lines = 'a\n'.repeat(lineCount);
      const result = zSemanticTokens(coloringInput(`run_code code='print "${lines}"'\n`));

      expect(result.data.length).toBeGreaterThan(0);
      expect(result.data.length).toBeLessThan(lineCount * SEMANTIC_TOKEN_WIDTH);
    });
  });
});
