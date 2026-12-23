import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("複合コマンドを解析する場合", () => {
		arithmeticCases();
		repeatCases();
		separatorCases();
	});
});

function arithmeticCases() {
	test("二段の算術括弧をforヘッダの終端と区別する", () => {
		const expression = "((1)+2)";

		const source = "for ((i=" + expression + "; i<4; i++)); do :; done";
		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "forCommand") {
			throw new Error("for required");
		}

		expect(command.header.arithmetic?.raw).toBe(
			"((i=" + expression + "; i<4; i++))",
		);
	});

	test("三段の算術括弧をforヘッダの終端と区別する", () => {
		const expression = "(((1)+2))";

		const source = "for ((i=" + expression + "; i<4; i++)); do :; done";
		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "forCommand") {
			throw new Error("for required");
		}

		expect(command.header.arithmetic?.raw).toBe(
			"((i=" + expression + "; i<4; i++))",
		);
	});
}

function repeatCases() {
	test("repeatの回数不足を診断する", () => {
		const source = "repeat ; do :; done";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});

	test("caseの比較対象不足を診断する", () => {
		const source = "case ; in *) :;; esac";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});

	test("caseのパターン不足を診断する", () => {
		const source = "case x in ) :;; esac";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});

	test("算術forの区切りがない場合を診断する", () => {
		const source = "for ((i=1)); do :; done";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});

	test("算術forの区切りが一つだけの場合を診断する", () => {
		const source = "for ((i=1; i<3)); do :; done";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});
}

function separatorCases() {
	test("算術forの区切りは置換内や括弧内のセミコロンと区別する", () => {
		const source = "for ((i=$(print 0; print 1); i<3; i++)); do :; done";

		expect(parse(source).diagnostics).toEqual([]);
	});

	test("算術forは通常の括弧を含むヘッダ全体を保持する", () => {
		const source = 'for ((i=(1+(2)); i<4; i++)); do print "$i"; done';
		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "forCommand") {
			throw new Error("for required");
		}

		expect(command.header.arithmetic?.raw).toBe("((i=(1+(2)); i<4; i++))");
		expect(
			findAll({ root: command.body, kind: "simpleCommand" })[0].invocation
				.commandName?.value,
		).toBe("print");
	});

	test("forの変数不足を診断する", () => {
		const source = "for ; do :; done";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});

	test("selectの変数不足を診断する", () => {
		const source = "select ; do :; done";

		expect(
			parse(source).diagnostics.some((node) => node.kind === "unexpectedToken"),
		).toBe(true);
	});
}
