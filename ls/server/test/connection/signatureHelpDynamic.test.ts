import { describe, expect, test } from "vitest";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { createTestProject } from "./provider";

describe("zSignatureHelp", () => {
	describe("入力中の引数を選ぶ場合", () => {
		dynamicCases();
		lineBreakCases();
		separatorCases();
	});
});

function dynamicCases() {
	test("動的な引数名を静的な名前へ対応付けない", () => {
		const source = `greet "\${key}=val¦ue"`;
		const index = 0;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("途中に展開がある引数名を対応付けない", () => {
		const source = `greet "tw\${key}=val¦ue"`;
		const index = 0;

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

function lineBreakCases() {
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

	test("コマンド置換内の引数位置を選ぶ", () => {
		const source = 'print "$(greet a ¦)"';
		const index = 1;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("パイプ先の呼び出しの引数位置を選ぶ", () => {
		const source = "print x | greet ¦";
		const index = 0;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});
}

function separatorCases() {
	test("セミコロン後の呼び出しの引数位置を選ぶ", () => {
		const source = "greet a; greet ¦";
		const index = 0;

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			activeParameter: index,
			signatures: [{ activeParameter: index, parameters: expect.any(Array) }],
		});
	});

	test("改行後の別位置へ署名を持ち越さない", () => {
		const source = "greet a\n¦";

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toBeNull();
	});

	test("セミコロン後の別コマンドへ署名を持ち越さない", () => {
		const source = "greet a; print ¦";

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toBeNull();
	});
}
