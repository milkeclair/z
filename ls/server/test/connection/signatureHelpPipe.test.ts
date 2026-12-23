import { describe, expect, test } from "vitest";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { createTestProject } from "./provider";

describe("zSignatureHelp", () => {
	describe("入力中の引数を選ぶ場合", () => {
		pipeCases();
		test("行末コメント内で署名を返さない", checkComment);
	});
});

function pipeCases() {
	test("パイプ後の別コマンドへ署名を持ち越さない", () => {
		const source = "greet a | print ¦";

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toBeNull();
	});

	test("コメント内で署名を返さない", () => {
		const source = "# greet ¦";

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toBeNull();
	});

	test("通常の文字列内で署名を返さない", () => {
		const source = 'print "greet ¦"';

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toBeNull();
	});

	test("リダイレクト先で署名を返さない", () => {
		const source = "greet a > ¦";

		const { request } = createTestProject(source);

		const signature = zSignatureHelp(request);

		expect(signature).toBeNull();
	});
}

function checkComment() {
	const source = "greet a # ¦";

	const { request } = createTestProject(source);

	const signature = zSignatureHelp(request);

	expect(signature).toBeNull();
}
