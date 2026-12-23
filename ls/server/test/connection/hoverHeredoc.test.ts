import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { zCompletionResolve } from "../../src/connection/completionResolve";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { createTestProject } from "./provider";

describe("zHover", () => {
	describe("定義と呼び出し位置を解決する場合", () => {
		heredocCases();
		test("同一ファイルの直前の再定義を優先する", checkNearest);
	});
	describe("引数の説明を表示する場合", () => {
		restCases();
	});
});

function heredocCases() {
	test("ヒアドキュメント内の同名テキストから定義へ移動しない", () => {
		const source = "print <<END\ngr¦eet\nEND";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("複数名の定義から選択した名前そのものへ移動する", () => {
		const { request } = createTestProject(
			"# Multi\nfunction first sec¦ond { : }\n",
			"",
		);

		const definition = zDefinition(request);

		expect(definition).toMatchObject({
			range: {
				start: { line: 1, character: 15 },
				end: { line: 1, character: 21 },
			},
		});
	});
}

function checkNearest() {
	const { request, document: requestDocument } = createTestProject(
		"# Local\ngreet() { : }\ngr¦eet\n",
	);

	const hover = zHover(request);

	expect(hover).toMatchObject({
		contents: { value: expect.stringContaining("Local") },
	});
	const definition = zDefinition(request);

	expect(definition?.uri).toBe(requestDocument.uri);
	const item = zCompletion(request)?.[0];

	if (!item) {
		throw new Error("local completion required");
	}

	expect(
		zCompletionResolve({ result: item, snapshot: request.snapshot })
			.documentation,
	).toMatchObject({
		value: expect.stringContaining("Local"),
	});
}

function restCases() {
	test("restのアスタリスクを表示し、引数がなければsignatureを返さない", () => {
		const { request } = createTestProject(
			"helper x ¦",
			"# $*: all arguments\nhelper() { : }\n",
		);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({ signatures: [{ label: "helper $*" }] });
		const { request: request2 } = createTestProject(
			"helper ¦",
			"helper() { : }",
		);

		const signature2 = zSignatureHelp(request2);

		expect(signature2).toBeNull();
	});

	test("呼び出し引数の説明を返す", () => {
		const { request } = createTestProject('greet "hello ¦world"');

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("first") },
		});
	});

	test("二重引用された名前付き引数の説明を返す", () => {
		const source = 'greet "two=val¦ue"';

		const { request } = createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("option two") },
		});
	});
}
