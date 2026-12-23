import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";
import { partsRaw } from "./wordFixture";

describe("Parser.parse", () => {
	describe("単語を解析する場合", () => {
		test(
			"配列内の位置パラメータと特殊パラメータもraw全体を表す",
			checkArrayParameter,
		);
		test("配列代入は括弧内を含めてassignとして読む", checkArrayValue);
		test(
			"配列代入のword partsは括弧と区切り空白を含めてraw全体を表す",
			checkArrayWord,
		);
		test("prefixの配列代入はcommandNameの前に保持する", checkPrefix);
	});
});

function checkArrayParameter() {
	const command = itemCommand(
		parse("local args=($@) pids=($!)\n").ast.body.items[0],
	);

	expect(
		command.invocation.arguments.map((argument) => ({
			raw: argument.raw,
			partsRaw: partsRaw(argument.parts),
		})),
	).toEqual([
		{
			raw: "args=($@)",
			partsRaw: "args=($@)",
		},
		{
			raw: "pids=($!)",
			partsRaw: "pids=($!)",
		},
	]);
}

function checkArrayValue() {
	const result = parse("local arr=($REPLY) empty=() name+=(a b)\n");
	const command = itemCommand(result.ast.body.items[0]);

	expect(result.diagnostics).toEqual([]);
	expect(command.semantic).toMatchObject({
		role: "declaration",
		declaration: {
			assignments: [
				{
					target: { name: { value: "arr" } },
					operator: "=",
					value: {
						value: {
							raw: "($REPLY)",
						},
					},
				},
				{
					target: { name: { value: "empty" } },
					operator: "=",
					value: {
						value: {
							raw: "()",
						},
					},
				},
				{
					target: { name: { value: "name" } },
					operator: "+=",
					value: {
						value: {
							raw: "(a b)",
						},
					},
				},
			],
		},
	});
}

function checkArrayWord() {
	const result = parse(
		`local words=( \${=str} ) result=($log $failed $compact)\n`,
	);
	const command = itemCommand(result.ast.body.items[0]);

	if (command.semantic.role !== "declaration") {
		throw new Error("declarationではありません");
	}

	const [words, resultAssignment] = command.semantic.declaration.assignments;

	expect(command.invocation.arguments[0].raw).toBe(`words=( \${=str} )`);
	expect(partsRaw(command.invocation.arguments[0].parts)).toBe(
		`words=( \${=str} )`,
	);
	expect(command.invocation.arguments[1].raw).toBe(
		"result=($log $failed $compact)",
	);
	expect(partsRaw(command.invocation.arguments[1].parts)).toBe(
		"result=($log $failed $compact)",
	);
	expect(words.value?.value.raw).toBe(`( \${=str} )`);
	expect(partsRaw(words.value?.value.parts ?? [])).toBe(`( \${=str} )`);
	expect(resultAssignment.value?.value.raw).toBe("($log $failed $compact)");
	expect(partsRaw(resultAssignment.value?.value.parts ?? [])).toBe(
		"($log $failed $compact)",
	);
}

function checkPrefix() {
	const result = parse("args=($@) echo ok\n");
	const command = itemCommand(result.ast.body.items[0]);

	expect(result.diagnostics).toEqual([]);
	expect(command.prefix.prefixAssignments).toMatchObject([
		{
			target: { name: { value: "args" } },
			value: {
				value: {
					raw: "($@)",
				},
			},
		},
	]);
	expect(command.invocation.commandName?.value).toBe("echo");
}
