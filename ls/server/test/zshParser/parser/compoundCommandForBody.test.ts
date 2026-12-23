import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("複合コマンドを解析する場合", () => {
		forBodyCases();
		foreachBodyCases();
		shortRepeatCases();
	});
});

function forBodyCases() {
	test("算術forの本体を構造として保持する", () => {
		const source = 'for ((i=0; i<3; i++)); do print "$i"; done';
		const kind = "forCommand";

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind,
			body: { kind: "list", items: expect.any(Array) },
		});
		expect(
			findAll({ root: result.ast, kind: "simpleCommand" }).some(
				(node) => node.invocation.commandName?.value === "print",
			),
		).toBe(true);
	});

	test("selectの本体を構造として保持する", () => {
		const source = 'select item in one two; do print "$item"; done';
		const kind = "selectCommand";

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind,
			body: { kind: "list", items: expect.any(Array) },
		});
		expect(
			findAll({ root: result.ast, kind: "simpleCommand" }).some(
				(node) => node.invocation.commandName?.value === "print",
			),
		).toBe(true);
	});
}

function foreachBodyCases() {
	test("foreachの本体を構造として保持する", () => {
		const source = 'foreach item (one two)\nprint "$item"\nend';
		const kind = "foreachCommand";

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind,
			body: { kind: "list", items: expect.any(Array) },
		});
		expect(
			findAll({ root: result.ast, kind: "simpleCommand" }).some(
				(node) => node.invocation.commandName?.value === "print",
			),
		).toBe(true);
	});

	test("do形式のrepeat本体を構造として保持する", () => {
		const source = "repeat 3 do print ok; done";
		const kind = "repeatCommand";

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind,
			body: { kind: "list", items: expect.any(Array) },
		});
		expect(
			findAll({ root: result.ast, kind: "simpleCommand" }).some(
				(node) => node.invocation.commandName?.value === "print",
			),
		).toBe(true);
	});
}

function shortRepeatCases() {
	test("単一コマンドのrepeat本体を構造として保持する", () => {
		const source = "repeat 3 print ok";
		const kind = "repeatCommand";

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind,
			body: { kind: "list", items: expect.any(Array) },
		});
		expect(
			findAll({ root: result.ast, kind: "simpleCommand" }).some(
				(node) => node.invocation.commandName?.value === "print",
			),
		).toBe(true);
	});

	test("グループ形式のrepeat本体を構造として保持する", () => {
		const source = "repeat 3 { print ok }";
		const kind = "repeatCommand";

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind,
			body: { kind: "list", items: expect.any(Array) },
		});
		expect(
			findAll({ root: result.ast, kind: "simpleCommand" }).some(
				(node) => node.invocation.commandName?.value === "print",
			),
		).toBe(true);
	});
}
