import { describe, expect, test } from "vitest";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { createTestProject } from "./provider";

describe("zSignatureHelp", () => {
	describe("入力中の引数を選ぶ場合", () => {
		namedCases();
		quotedCases();
	});
});

function namedCases() {
	test("引用された名前付き引数を位置引数として数えない", () => {
		const source = 'greet "one=value" ¦';
		const index = 0;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("二重引用された名前付き引数の署名を選ぶ", () => {
		const source = 'greet "two=val¦ue"';
		const index = 3;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("動的な値を持つ名前付き引数の署名を選ぶ", () => {
		const source = 'greet "two=$val¦ue"';
		const index = 3;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});
}

function quotedCases() {
	test("単引用された名前付き引数の署名を選ぶ", () => {
		const source = "greet 'two=val¦ue'";
		const index = 3;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("供給済みの名前付き引数を除いて位置引数を選ぶ", () => {
		const source = 'greet "two=value" one=value ¦';
		const index = 0;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("名前付き引数の後の位置引数を数える", () => {
		const source = 'greet "two=value" first ¦';
		const index = 1;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});
}
