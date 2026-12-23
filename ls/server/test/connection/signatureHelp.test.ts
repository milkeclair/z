import { describe, expect, test } from "vitest";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { createTestProject } from "./provider";

describe("zSignatureHelp", () => {
	describe("入力中の引数を選ぶ場合", () => {
		positionalCases();
		continuationCases();
	});
});

function positionalCases() {
	test("最初の位置引数を入力中は第1引数を選ぶ", () => {
		const source = "greet ¦";
		const index = 0;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("空白を含む引数の後は第2引数を選ぶ", () => {
		const source = 'greet "hello world" ¦';
		const index = 1;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("改行を含む引数の後は第2引数を選ぶ", () => {
		const source = 'greet "hello\nworld" ¦';
		const index = 1;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});
}

function continuationCases() {
	test("行継続した引数の後は第2引数を選ぶ", () => {
		const source = "greet a " + "\\" + "\n ¦";
		const index = 1;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("名前付き引数を位置引数として数えない", () => {
		const source = "greet one=value ¦";
		const index = 0;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("入力中の名前付き引数に対応する署名を選ぶ", () => {
		const source = "greet two=val¦ue";
		const index = 3;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});
}
