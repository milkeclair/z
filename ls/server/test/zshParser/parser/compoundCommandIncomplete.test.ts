import { describe, expect, test } from "vitest";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("複合コマンドを解析する場合", () => {
		test(
			"未終端のreserved commandは次の行の関数定義を吸い込まない",
			checkIncomplete,
		);
		test("条件内のifを越えて外側のfiまで読む", checkCondition);
		test("条件内のifを越えて外側のfiまで読む", checkNestedIf);
		test("条件内のwhileを越えて外側のdoneまで読む", checkNestedWhile);
	});
});

function checkIncomplete() {
	const result = parse("if true; then echo ok\nfoo() { echo hi }\n");

	expect(result.diagnostics.map((diagnostic) => diagnostic.kind)).toEqual([
		"missingCompoundEnd",
	]);
	expect(result.ast.body.items).toHaveLength(2);
	expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
		kind: "ifCommand",
		syntax: { close: null },
	});
	expect(commandFromItem(result.ast.body.items[1])).toMatchObject({
		kind: "functionDefinition",
		header: {
			names: [
				{
					raw: "foo",
				},
			],
		},
	});
}

function checkCondition() {
	const syntax = "if";
	const source = "if if true; then true; fi; then true; fi";
	const end = "fi";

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
}

function checkNestedIf() {
	const syntax = "if";
	const source = "if if if true; then true; fi; then true; fi; then true; fi";
	const end = "fi";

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
}

function checkNestedWhile() {
	const syntax = "while";
	const source = "while while false; do true; done; do true; done";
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
}
