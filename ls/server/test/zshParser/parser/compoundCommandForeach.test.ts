import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("複合コマンドを解析する場合", () => {
		foreachCases();
		enumerationCases();
		branchesCases();
	});
});

function foreachCases() {
	test("foreachの変数不足を診断する", () => {
		const source = "foreach (one two)\n:\nend";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});

	test("doという名前のループ変数を保持する", () => {
		const source = 'for do in one; do print "$do"; done';

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "forCommand") {
			throw new Error("for command required");
		}

		expect(command.header.variables).toHaveLength(1);
		expect(command.header.words?.length).toBeGreaterThan(0);
	});

	test("inという名前のループ変数を保持する", () => {
		const source = 'for in in one; do print "$in"; done';

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "forCommand") {
			throw new Error("for command required");
		}

		expect(command.header.variables).toHaveLength(1);
		expect(command.header.words?.length).toBeGreaterThan(0);
	});
}

function enumerationCases() {
	test("括弧で囲んだ列挙値を保持する", () => {
		const source = 'for item (one two); do print "$item"; done';

		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "forCommand") {
			throw new Error("for command required");
		}

		expect(command.header.variables).toHaveLength(1);
		expect(command.header.words?.length).toBeGreaterThan(0);
	});

	test("repeatのdo形式が未終端なら構文診断を返す", () => {
		expect(
			parse("repeat 3 do print x").diagnostics.map((item) => item.kind),
		).toEqual(["missingCompoundEnd"]);
	});
}

function branchesCases() {
	test("ifの各条件、本体、else、redirectを辿れる", () => {
		const result = parse(
			"if ready; then first() { : }; elif other; then second() { : }; else third() { : }; fi >out",
		);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "ifCommand") {
			throw new Error("if command required");
		}

		expect(command.branches).toHaveLength(2);
		expect(command.branches[0].condition.items).toHaveLength(1);
		expect(command.branches[1].body.items).toHaveLength(1);
		expect(command.elseBody?.items).toHaveLength(1);
		expect(command.syntax.postBodyRedirects[0].target?.raw).toBe("out");
		expect(
			findAll({ root: result.ast, kind: "functionDefinition" }).map(
				(node) => node.header.names[0].raw,
			),
		).toEqual(["first", "second", "third"]);
	});

	test("通常forの本体を構造として保持する", () => {
		const source = 'for item in one "two three"; do print "$item"; done';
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
}
