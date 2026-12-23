import { describe, expect, test } from "vitest";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("複合コマンドを解析する場合", () => {
		nestedUntilCases();
		argumentsCases();
	});
});

function nestedUntilCases() {
	test("条件内のuntilを越えて外側のdoneまで読む", () => {
		const syntax = "until";
		const source = "until until true; do false; done; do true; done";
		const end = "done";

		const result = parse(`${source} >output\necho after\n`);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(2);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: syntax + "Command",
			syntax: {
				raw: `${source} >output`,
				close: { start: { offset: source.length - end.length } },
				postBodyRedirects: [{ operator: ">", target: { raw: "output" } }],
			},
		});
		expect(commandFromItem(result.ast.body.items[1])).toMatchObject({
			kind: "simpleCommand",
			invocation: {
				commandName: { value: "echo" },
				arguments: [{ raw: "after" }],
			},
		});
	});

	test("if本体の予約語引数で入れ子を開始しない", () => {
		const source = "if true; then echo if fi; fi";

		const result = parse(`${source}\n`);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: source.split(" ")[0] + "Command",
			syntax: { raw: source },
		});
	});
}

function argumentsCases() {
	test("while本体の予約語引数で入れ子を開始しない", () => {
		const source = "while false; do echo while done; done";

		const result = parse(`${source}\n`);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: source.split(" ")[0] + "Command",
			syntax: { raw: source },
		});
	});

	test("until本体の予約語引数で入れ子を開始しない", () => {
		const source = "until true; do echo until done; done";

		const result = parse(`${source}\n`);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: source.split(" ")[0] + "Command",
			syntax: { raw: source },
		});
	});

	test("ループ変数のwhileを構文の開始にしない", () => {
		const source = "for while in one two; do echo done; done";

		const result = parse(`${source}\n`);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: source.split(" ")[0] + "Command",
			syntax: { raw: source },
		});
	});
}
