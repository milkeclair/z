import { describe, expect, test } from "vitest";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("構文の階層を解析する場合", () => {
		test("groupのalways句は同じcommandに保持する", checkAlways);
		test(
			"logicalOperator直後の閉じbraceはgroupのcloseBraceとして残す",
			checkLogical,
		);
	});
});

function checkAlways() {
	const result = parse("{ echo try } always { echo always }\n");
	const command = commandFromItem(result.ast.body.items[0]);

	expect(result.diagnostics).toEqual([]);
	expect(result.ast.body.items).toHaveLength(1);
	expect(command).toMatchObject({
		kind: "groupCommand",
		block: {
			always: {
				kind: "alwaysClause",
				body: {
					kind: "groupCommand",
					body: {
						items: [
							{
								sublist: {
									first: {
										first: {
											kind: "simpleCommand",
											invocation: {
												commandName: {
													value: "echo",
												},
											},
										},
									},
								},
							},
						],
					},
				},
			},
		},
	});
}

function checkLogical() {
	const result = parse("{ foo && }\n");
	const command = commandFromItem(result.ast.body.items[0]);

	expect(result.diagnostics.map((diagnostic) => diagnostic.kind)).toEqual([
		"unknownCommand",
	]);
	expect(command).toMatchObject({
		kind: "groupCommand",
		block: {
			closeBrace: {
				start: {
					offset: 9,
				},
			},
		},
	});
}
