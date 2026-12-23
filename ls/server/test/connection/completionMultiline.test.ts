import { describe, expect, test, vi } from "vitest";
import type { CompletionItem } from "vscode-languageserver/node";
import { zCompletion } from "../../src/connection/completion";
import { zCompletionResolve } from "../../src/connection/completionResolve";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { numberRange } from "../../src/util/numberRange";
import { Lexer } from "../../src/zshParser/lexer";
import { createTestProject } from "./provider";

describe("zCompletion", () => {
	describe("カーソル位置から補完する場合", () => {
		multilineCases();
		test("glob・引用符・modifier名はリテラルとして挿入する", checkGlob);
		test(
			"resolveは現在のsnapshotの文書情報を使い、入力itemを変更しない",
			checkResolve,
		);
	});
	describe("キャッシュ済みの解析結果を利用する場合", () => {
		test("要求処理は文書を再解析せず、同じsnapshotを参照する", checkCached);
	});
});

function multilineCases() {
	test("複数行のcommand wordには不正なcompletion editを返さない", () => {
		const { request } = createTestProject("gr" + "\\" + "\\ne¦et");

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("substitution内部のcommandを探索する", () => {
		const { request } = createTestProject('print "$(gr¦)"');

		const completion = zCompletion(request);

		expect(completion?.[0].label).toBe("greet");
	});

	test("静的な引用名を索引化し、挿入時に引用する", () => {
		const { request } = createTestProject(
			"¦",
			"function 'hello world' 'if' { : }\n",
		);

		const completion = zCompletion(request);

		expect(
			completion?.map((item) => [item.label, item.textEdit]),
		).toMatchObject([
			["hello world", { newText: "'hello world'" }],
			["if", { newText: "'if'" }],
		]);
	});
}

function checkGlob() {
	const quoted = "'a'" + "\\" + "''b'";
	const { request } = createTestProject(
		"¦",
		"function 'hello?' command " + quoted + " { : }",
	);

	const completion = zCompletion(request);

	expect(
		completion?.map((item) => [item.label, item.textEdit?.newText]),
	).toEqual([
		["hello?", "'hello?'"],
		["command", "'command'"],
		["a'b", quoted],
	]);
}

function checkResolve() {
	const { request } = createTestProject("gr¦");
	const item = zCompletion(request)?.[0];

	if (!item) {
		throw new Error("completion required");
	}

	const resolved = zCompletionResolve({
		result: item,
		snapshot: request.snapshot,
	});

	expect(item.documentation).toBeUndefined();
	expect(resolved.documentation).toMatchObject({
		value: expect.stringContaining("Greeting"),
	});
	const invalid: CompletionItem = { label: "greet" };
	invalid.data = { uri: 1 };
	expect(
		zCompletionResolve({ result: invalid, snapshot: request.snapshot }),
	).toEqual(invalid);
	expect(invalid.data).toEqual({ uri: 1 });
}

function checkCached() {
	const { request, definitionUri: requestDefinitionUri } =
		createTestProject("gr¦eet");
	const spy = vi.spyOn(Lexer, "tokenize");

	for (const _attempt of numberRange({ start: 0, end: 10 })) {
		const item = zCompletion(request)?.[0];

		const definition = zDefinition(request);

		expect(definition?.uri).toBe(requestDefinitionUri);
		const hover = zHover(request);

		expect(hover).not.toBeNull();
		zSignatureHelp(request);

		if (item) {
			zCompletionResolve({ result: item, snapshot: request.snapshot });
		}
	}

	expect(spy).not.toHaveBeenCalled();
}
