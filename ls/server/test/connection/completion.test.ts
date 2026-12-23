import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { createTestProject } from "./provider";

describe("zCompletion", () => {
	describe("カーソル位置から補完する場合", () => {
		plainCases();
		quotedCases();
		indentationCases();
	});
});

function plainCases() {
	test("引用のないコマンド名全体を置き換える", () => {
		const source = "gr¦eet";

		const result = zCompletion(createTestProject(source).request);

		expect(result).toHaveLength(1);
		expect(result?.[0]).toMatchObject({
			label: "greet",
			textEdit: {
				range: {
					start: { line: 0, character: 0 },
					end: { line: 0, character: source.length - 1 },
				},
				newText: "greet",
			},
		});
	});

	test("二重引用されたコマンド名全体を置き換える", () => {
		const source = '"gr¦eet"';

		const result = zCompletion(createTestProject(source).request);

		expect(result).toHaveLength(1);
		expect(result?.[0]).toMatchObject({
			label: "greet",
			textEdit: {
				range: {
					start: { line: 0, character: 0 },
					end: { line: 0, character: source.length - 1 },
				},
				newText: "greet",
			},
		});
	});
}

function quotedCases() {
	test("単引用されたコマンド名全体を置き換える", () => {
		const source = "'gr¦eet'";

		const result = zCompletion(createTestProject(source).request);

		expect(result).toHaveLength(1);
		expect(result?.[0]).toMatchObject({
			label: "greet",
			textEdit: {
				range: {
					start: { line: 0, character: 0 },
					end: { line: 0, character: source.length - 1 },
				},
				newText: "greet",
			},
		});
	});

	test("空の文書のコマンド位置で補完する", () => {
		const source = "¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("字下げの後のコマンド位置で補完する", () => {
		const source = "  ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});
}

function indentationCases() {
	test("空行と字下げの後で補完する", () => {
		const source = "\n  ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("セミコロンの後の空位置で補完する", () => {
		const source = "print x; ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("パイプの後の空位置で補完する", () => {
		const source = "print x | ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("論理積の後の空位置で補完する", () => {
		const source = "true && ¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});
}
