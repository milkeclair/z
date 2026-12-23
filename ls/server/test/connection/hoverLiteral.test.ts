import { describe, expect, test } from "vitest";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import { createTestProject } from "./provider";

describe("zHover", () => {
	describe("定義と呼び出し位置を解決する場合", () => {
		literalCases();
		conditionCases();
		variableCases();
	});
});

function literalCases() {
	test("文字列の同名テキストから定義へ移動しない", () => {
		const source = 'print "gr¦eet"';

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("コメントの同名テキストから定義へ移動しない", () => {
		const source = "# gr¦eet";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("リダイレクト先の同名テキストから定義へ移動しない", () => {
		const source = "print > gr¦eet";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});
}

function conditionCases() {
	test("条件式の同名テキストから定義へ移動しない", () => {
		const source = "[[ gr¦eet ]]";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("算術式の同名テキストから定義へ移動しない", () => {
		const source = "(( gr¦eet ))";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("代入値の同名テキストから定義へ移動しない", () => {
		const source = "value=gr¦eet";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});
}

function variableCases() {
	test("変数の同名テキストから定義へ移動しない", () => {
		const source = "$gr¦eet";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("command指定の同名テキストから定義へ移動しない", () => {
		const source = "command gr¦eet";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("builtin指定の同名テキストから定義へ移動しない", () => {
		const source = "builtin gr¦eet";

		const { request } = createTestProject(source);

		const definition = zDefinition(request);

		expect(definition).toBeNull();
		const hover = zHover(request);

		expect(hover).toBeNull();
	});
}
