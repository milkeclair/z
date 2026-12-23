import { describe, expect, test } from "vitest";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import { createTestProject } from "./provider";

describe("zHover", () => {
	describe("定義と呼び出し位置を解決する場合", () => {
		definitionCases();
		escapeCases();
		execCases();
	});
});

function definitionCases() {
	test("通常の関数呼び出しの定義と説明を返す", () => {
		const source = "gr¦eet x";

		const { request, definitionUri: requestDefinitionUri } =
			createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("Greeting") },
		});
		const definition = zDefinition(request);

		expect(definition).toEqual({
			uri: requestDefinitionUri,
			range: {
				start: { line: 6, character: 11 },
				end: { line: 6, character: 16 },
			},
		});
	});

	test("引用された関数呼び出しの定義と説明を返す", () => {
		const source = '"gr¦eet" x';

		const { request, definitionUri: requestDefinitionUri } =
			createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("Greeting") },
		});
		const definition = zDefinition(request);

		expect(definition).toEqual({
			uri: requestDefinitionUri,
			range: {
				start: { line: 6, character: 11 },
				end: { line: 6, character: 16 },
			},
		});
	});
}

function escapeCases() {
	test("エスケープされた関数呼び出しの定義と説明を返す", () => {
		const source = "gr\\¦eet x";

		const { request, definitionUri: requestDefinitionUri } =
			createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("Greeting") },
		});
		const definition = zDefinition(request);

		expect(definition).toEqual({
			uri: requestDefinitionUri,
			range: {
				start: { line: 6, character: 11 },
				end: { line: 6, character: 16 },
			},
		});
	});

	test("置換内の関数呼び出しの定義と説明を返す", () => {
		const source = 'print "$(gr¦eet x)"';

		const { request, definitionUri: requestDefinitionUri } =
			createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("Greeting") },
		});
		const definition = zDefinition(request);

		expect(definition).toEqual({
			uri: requestDefinitionUri,
			range: {
				start: { line: 6, character: 11 },
				end: { line: 6, character: 16 },
			},
		});
	});
}

function execCases() {
	test("execで呼び出す関数の定義と説明を返す", () => {
		const source = "exec gr¦eet x";

		const { request, definitionUri: requestDefinitionUri } =
			createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("Greeting") },
		});
		const definition = zDefinition(request);

		expect(definition).toEqual({
			uri: requestDefinitionUri,
			range: {
				start: { line: 6, character: 11 },
				end: { line: 6, character: 16 },
			},
		});
	});

	test("引数の同名テキストから定義へ移動しない", () => {
		const source = "print gr¦eet";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});
}
