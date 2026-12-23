import { describe, expect, test } from "vitest";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("条件式と算術式を解析する場合", () => {
		substitutionCases();
		conditionCases();
		newlineCases();
		test("条件コマンドの終端がない場合は専用diagnosticを返す", checkTerminator);
	});
});

function substitutionCases() {
	test("置換内部の]]で外側の条件を閉じない", () => {
		const source = "[[ $( [[ -n x ]] && print x ) == x ]]";
		const result = parse(source + " && print yes");

		expect(result.diagnostics).toEqual([]);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: "opaqueCommand",
			expression: { syntax: "condition" },
			raw: source,
		});
	});

	test("POSIX文字クラスを新しい条件式として扱わない", () => {
		const source = "[[ $char == [[:space:]] ]]";
		const result = parse(source + "; print done");

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(2);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: "opaqueCommand",
			expression: { syntax: "condition" },
			raw: source,
		});
	});
}

function conditionCases() {
	test("条件コマンドはunknown診断にせずopaqueCommandとして読む", () => {
		const result = parse("[[ -n $value ]] && echo ok\n");
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(command).toMatchObject({
			kind: "opaqueCommand",
			expression: {
				syntax: "condition",
				close: {
					start: {
						offset: 13,
					},
				},
			},
			raw: "[[ -n $value ]]",
		});
	});

	test("算術コマンドはunknown診断にせずopaqueCommandとして読む", () => {
		const result = parse("(( count++ ))\n");
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(command).toMatchObject({
			kind: "opaqueCommand",
			expression: {
				syntax: "arithmetic",
				close: {
					start: {
						offset: 11,
					},
				},
			},
			raw: "(( count++ ))",
		});
	});
}

function newlineCases() {
	test("条件コマンドは改行を含んで終端まで読む", () => {
		const result = parse("[[ -n $value &&\n  -n $other ]]\n");
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(command).toMatchObject({
			kind: "opaqueCommand",
			expression: {
				syntax: "condition",
				close: {
					start: {
						offset: 28,
					},
				},
			},
			raw: "[[ -n $value &&\n  -n $other ]]",
		});
	});

	test("算術コマンドは改行を含んで終端まで読む", () => {
		const result = parse("(( 1 +\n  2 ))\n");
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(command).toMatchObject({
			kind: "opaqueCommand",
			expression: {
				syntax: "arithmetic",
				close: {
					start: {
						offset: 11,
					},
				},
			},
			raw: "(( 1 +\n  2 ))",
		});
	});
}

function checkTerminator() {
	const result = parse("[[ -n $value\n");
	const command = commandFromItem(result.ast.body.items[0]);

	expect(result.diagnostics.map((diagnostic) => diagnostic.kind)).toEqual([
		"missingConditionEnd",
	]);
	expect(command).toMatchObject({
		kind: "opaqueCommand",
		expression: { syntax: "condition", close: null },
	});
}
