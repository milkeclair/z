import { describe, expect, test } from "vitest";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("関数の宣言形式を解析する場合", declarationCases);
	describe("function形式の括弧を解析する場合", parenthesesCases);
});

function declarationCases() {
	test("sh互換形式では関数名、括弧の範囲、本体を保持する", () => {
		const command = commandFromItem(
			parse("foo() { echo hi }\n").ast.body.items[0],
		);
		expect(command).toMatchObject({
			kind: "functionDefinition",
			header: {
				form: "shCompatible",
				names: [{ raw: "foo" }],
				parentheses: {
					open: { start: { offset: 3 }, end: { offset: 4 } },
					close: { start: { offset: 4 }, end: { offset: 5 } },
				},
			},
		});

		if (
			command.kind !== "functionDefinition" ||
			command.body.kind !== "groupCommand"
		) {
			throw new Error("関数の本体がグループではありません");
		}

		expect(
			itemCommand(command.body.body.items[0]).invocation.commandName?.value,
		).toBe("echo");
	});

	test("function形式ではオプションと複数の関数名を保持する", () => {
		const result = parse("function -T foo bar () { echo hi }\n");
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: "functionDefinition",
			header: {
				form: "functionKeyword",
				options: [{ name: "-T" }],
				names: [{ raw: "foo" }, { raw: "bar" }],
			},
		});
	});
}

function parenthesesCases() {
	test("括弧を省略したfunction形式では両方の位置がnullになる", () => {
		const result = parse("function hello { : }");
		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: "functionDefinition",
			header: {
				form: "functionKeyword",
				names: [{ raw: "hello" }],
				parentheses: { open: null, close: null },
			},
		});
	});

	test("閉じ括弧の入力前は開き括弧の位置と診断を保持する", () => {
		const source = "function hello ( { : }";
		const result = parse(source);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: "functionDefinition",
			header: {
				parentheses: {
					open: { start: { offset: source.indexOf("(") } },
					close: null,
				},
			},
		});
		expect(result.diagnostics).toMatchObject([{ kind: "missingClosingParen" }]);
	});
}
