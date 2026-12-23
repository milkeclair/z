import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("プロセス置換を解析する場合", () => {
		test("入力プロセス置換の本体を保持する", checkInput);
		test("出力プロセス置換の本体を保持する", checkOutput);
		test("ファイル置換の本体を保持する", checkBody);
	});
});

function checkInput() {
	const raw = "<(print x)";
	const direction = "input";

	const result = parse("cat " + raw);

	expect(result.diagnostics).toEqual([]);
	const argument = itemCommand(result.ast.body.items[0]).invocation
		.arguments[0];

	expect(argument).toMatchObject({
		raw,
		parts: [
			{
				kind: "processSubstitution",
				raw,
				direction,
				body: {
					items: [
						{
							sublist: {
								first: {
									first: {
										kind: "simpleCommand",
										invocation: { commandName: { value: "print" } },
									},
								},
							},
						},
					],
				},
			},
		],
	});
}

function checkOutput() {
	const raw = ">(print x)";
	const direction = "output";

	const result = parse("cat " + raw);

	expect(result.diagnostics).toEqual([]);
	const argument = itemCommand(result.ast.body.items[0]).invocation
		.arguments[0];

	expect(argument).toMatchObject({
		raw,
		parts: [
			{
				kind: "processSubstitution",
				raw,
				direction,
				body: {
					items: [
						{
							sublist: {
								first: {
									first: {
										kind: "simpleCommand",
										invocation: { commandName: { value: "print" } },
									},
								},
							},
						},
					],
				},
			},
		],
	});
}

function checkBody() {
	const raw = "=(print x)";
	const direction = "file";

	const result = parse("cat " + raw);

	expect(result.diagnostics).toEqual([]);
	const argument = itemCommand(result.ast.body.items[0]).invocation
		.arguments[0];

	expect(argument).toMatchObject({
		raw,
		parts: [
			{
				kind: "processSubstitution",
				raw,
				direction,
				body: {
					items: [
						{
							sublist: {
								first: {
									first: {
										kind: "simpleCommand",
										invocation: { commandName: { value: "print" } },
									},
								},
							},
						},
					],
				},
			},
		],
	});
}
