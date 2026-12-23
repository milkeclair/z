import { describe, expect, test } from "vitest";
import { tokensInRange } from "../../../src/zshParser/parser/tokenTable";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("単語を解析する場合", () => {
		test("wordは変数参照をpartとして持つ", checkReferences);
		test("assignは同じword tokenからnameとvalueを分解する", checkAssignment);
		test("nodeのrangeから元のword tokenを逆引きできる", checkRanges);
	});
});

function checkReferences() {
	const command = itemCommand(parse("echo somevar=$other\n").ast.body.items[0]);
	const word = command.invocation.arguments[0];

	expect(word).toMatchObject({
		kind: "word",
		raw: "somevar=$other",
		parts: [
			{
				kind: "stringLiteral",
				value: "somevar=",
			},
			{
				kind: "variableReference",
				name: {
					value: "other",
				},
			},
		],
	});
	expect(word?.parts.map((part) => part.range)).toEqual([
		{
			start: { offset: 5, line: 0, character: 5 },
			end: { offset: 13, line: 0, character: 13 },
		},
		{
			start: { offset: 13, line: 0, character: 13 },
			end: { offset: 19, line: 0, character: 19 },
		},
	]);
}

function checkAssignment() {
	const command = itemCommand(
		parse("local somevar=$other\n").ast.body.items[0],
	);

	expect(command.semantic).toMatchObject({
		role: "declaration",
		declaration: {
			assignments: [
				{
					target: {
						name: {
							value: "somevar",
							range: {
								start: { offset: 6, line: 0, character: 6 },
								end: { offset: 13, line: 0, character: 13 },
							},
						},
					},
					value: {
						range: {
							start: { offset: 14, line: 0, character: 14 },
							end: { offset: 20, line: 0, character: 20 },
						},
						value: {
							raw: "$other",
							parts: [
								{
									kind: "variableReference",
									name: {
										value: "other",
									},
								},
							],
						},
					},
				},
			],
		},
	});
}

function checkRanges() {
	const result = parse("local somevar=$other\n");
	const command = itemCommand(result.ast.body.items[0]);

	if (command.semantic.role !== "declaration") {
		throw new Error("declarationではありません");
	}

	const assignment = command.semantic.declaration.assignments[0];

	expect(
		tokensInRange(result.tokens, assignment.target.name.range).map(
			(token) => token.value,
		),
	).toEqual(["somevar=$other"]);
	expect(
		tokensInRange(
			result.tokens,
			assignment.value?.range ?? assignment.range,
		).map((token) => token.value),
	).toEqual(["somevar=$other"]);
}
