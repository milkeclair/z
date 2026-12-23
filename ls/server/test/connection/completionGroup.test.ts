import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { createTestProject } from "./provider";

describe("zCompletion", () => {
	describe("カーソル位置から補完する場合", () => {
		groupCases();
		whileCases();
		argumentsCases();
	});
});

function groupCases() {
	test("グループ冒頭の空位置で補完する", () => {
		const source = "{ ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("サブシェル冒頭の空位置で補完する", () => {
		const source = "( ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("ifの条件冒頭で補完する", () => {
		const source = "if ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("then節の冒頭で補完する", () => {
		const source = "if true; then ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});
}

function whileCases() {
	test("whileの条件冒頭で補完する", () => {
		const source = "while ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("for本体の冒頭で補完する", () => {
		const source = "for x in y; do ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("コマンド置換の冒頭で補完する", () => {
		const source = 'print "$(¦)"';

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("コマンド置換内の空白後で補完する", () => {
		const source = 'print "$(  ¦)"';

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});
}

function argumentsCases() {
	test("通常の引数では関数候補を出さない", () => {
		const source = "print gr¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("文字列内では関数候補を出さない", () => {
		const source = 'print "gr¦"';

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("コメント内では関数候補を出さない", () => {
		const source = "# gr¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("リダイレクト先では関数候補を出さない", () => {
		const source = "print > gr¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});
}
