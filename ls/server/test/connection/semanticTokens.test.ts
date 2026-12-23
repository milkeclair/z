import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { zSemanticTokens } from "../../src/connection/semanticTokens";
import { emptyShellEnvironment } from "../../src/diagnostics/emptyShellEnvironment";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { codeTokenTypes } from "../../src/serverCapability/semanticTokens";
import { appendItems } from "../../src/util/appendItems";
import { collectArray } from "../../src/util/collectArray";
import { numberRange } from "../../src/util/numberRange";
import { createTemporaryDirectories } from "../support/tempDirectories";

const TOKEN_WIDTH = 5;

const TYPE_OFFSET = 3;

const NESTING_DEPTH = 1000;

const SPAN_LIMIT = 50000;

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
	temporaryDirectories.cleanup();
});

function rawTokens(content: string) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-code-colors-"));
	temporaryDirectories.track(root);
	fs.writeFileSync(
		path.join(root, "definition.zsh"),
		"# $code [code | 'noop']: commands\nrun_code() { : }\n",
	);
	const document = TextDocument.create(
		pathToFileURL(path.join(root, "caller.zsh")).href,
		"shellscript",
		1,
		content,
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [document],
	});
	const diagnostics = refreshDiagnosticSnapshot({
		snapshot,
		environment: emptyShellEnvironment(),
	});
	const programs = diagnostics.files.get(document.uri)?.codePrograms ?? [];

	return { document, result: zSemanticTokens({ document, programs }) };
}

function tokens(content: string) {
	const { document, result } = rawTokens(content);

	type Decoded = {
		readonly text: string;
		readonly type: string;
		readonly line: number;
		readonly start: number;
		readonly end: number;
	};

	return numberRange({
		start: 0,
		end: result.data.length,
		step: TOKEN_WIDTH,
	}).reduce(
		(previous, index) => {
			const line = previous.line + result.data[index];
			const character = result.data[index]
				? result.data[index + 1]
				: previous.character + result.data[index + 1];
			const length = result.data[index + 2];
			const last = previous.tokens.at(-1);

			expect(length).toBeGreaterThan(0);

			if (last?.line === line) {
				expect(character).toBeGreaterThanOrEqual(last.end);
			}

			return {
				line,
				character,
				tokens: appendItems(previous.tokens, {
					text: document.getText({
						start: { line, character },
						end: { line, character: character + length },
					}),
					type: codeTokenTypes[result.data[index + TYPE_OFFSET]],
					line,
					start: character,
					end: character + length,
				}),
			};
		},
		{ line: 0, character: 0, tokens: collectArray<Decoded>() },
	).tokens;
}

describe("zSemanticTokens", () => {
	describe("コード引数を色分けする場合", highlightCases);

	describe("解析量の上限を守る場合", budgetCases);
});

function highlightCases() {
	test("コード内の構文要素を分類し、外側の文字列には適用しない", () => {
		const result = tokens(
			"run_code code='if true; then greet \"$value\" 123; # example\nfi'\n",
		);

		expect(result).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ text: "if", type: "keyword" }),
				expect.objectContaining({ text: "greet", type: "function" }),
				expect.objectContaining({ text: "$value", type: "variable" }),
				expect.objectContaining({ text: "123", type: "number" }),
				expect.objectContaining({ text: "# example", type: "comment" }),
			]),
		);
		expect(
			result.some(
				(token) =>
					token.text.includes("run_code") || token.text.includes("code="),
			),
		).toBe(false);
	});

	test("通常の引数にある予約語風の文字列をキーワードにしない", () => {
		expect(tokens("run_code code='print if'\n")).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ text: "if", type: "parameter" }),
			]),
		);
	});

	test("CRLF・日本語・入れ子・ANSI escapeでも物理的なUTF-16位置へ返す", () => {
		const source =
			"print 日本😀;\r\nrun_code code=\"run_code code='greet value'\"\r\n";
		const result = tokens(source);
		const greet = result.find(
			(token) => token.text === "greet" && token.type === "function",
		);

		expect(greet).toMatchObject({
			line: 1,
			start: source.split("\r\n")[1].indexOf("greet"),
		});
		expect(tokens(String.raw`run_code code=$'\x67reet value'` + "\n")).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					text: String.raw`\x67reet`,
					type: "function",
				}),
			]),
		);
	});

	test("型指定のない文字列を色分け対象にしない", () => {
		const source = "print 'greet'\n";

		expect(tokens(source)).toEqual([]);
	});

	test("許可値を色分け対象にしない", () => {
		const source = "run_code code='noop'\n";

		expect(tokens(source)).toEqual([]);
	});

	test("動的な文字列を色分け対象にしない", () => {
		const source = 'run_code code="$value"\n';

		expect(tokens(source)).toEqual([]);
	});
}

function budgetCases() {
	test("深いコマンド置換でも色分けを有界に返す", () => {
		const code = numberRange({ start: 0, end: NESTING_DEPTH }).reduce(
			(code) => 'print "$(' + code + ')"',
			"greet value",
		);
		const result = tokens("run_code code='" + code + "'\n");

		expect(result.length).toBeGreaterThan(0);
		expect(result.length).toBeLessThan(code.length);
	});

	test("大量の物理行にまたがる文字列でも出力token数を抑える", () => {
		const lines = "a\n".repeat(SPAN_LIMIT);
		const { result } = rawTokens("run_code code='print \"" + lines + "\"'\n");

		expect(result.data.length).toBeGreaterThan(0);
		expect(result.data.length).toBeLessThan(SPAN_LIMIT * TOKEN_WIDTH);
	});
}
