import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";
import { sublistFromItem } from "./sublistFromItem";
import { partsRaw } from "./wordFixture";

describe("Parser.parse", () => {
	describe("単語を解析する場合", () => {
		test(
			"parameter expansion内の#はcommentにせずwordとして読む",
			checkParameter,
		);
		test(
			"parameter expansion内の#は後続のlogical operatorを飲み込まない",
			checkModifier,
		);
		test(
			"ネストしたcommand substitutionは1つのwordとして読む",
			checkSubstitution,
		);
		test("単引用部分の変数を除外して二重引用部分だけを読む", checkSingleQuote);
	});
});

function checkParameter() {
	const result = parse(
		`local line_count=\${#lines[@]}\nstr=\${str##[[:space:]]##}\n`,
	);
	const firstCommand = itemCommand(result.ast.body.items[0]);
	const secondCommand = itemCommand(result.ast.body.items[1]);

	expect(result.diagnostics).toEqual([]);
	expect(firstCommand.semantic).toMatchObject({
		role: "declaration",
		declaration: {
			assignments: [
				{
					target: { name: { value: "line_count" } },
					value: {
						value: {
							raw: `\${#lines[@]}`,
						},
					},
				},
			],
		},
	});
	expect(secondCommand.prefix.prefixAssignments).toMatchObject([
		{
			target: { name: { value: "str" } },
			value: {
				value: {
					raw: `\${str##[[:space:]]##}`,
				},
			},
		},
	]);
}

function checkModifier() {
	const result = parse(`z.int.is.zero \${#function_names[@]} && return 1\n`);
	const sublist = sublistFromItem(result.ast.body.items[0]);

	expect(result.diagnostics).toEqual([]);
	expect(result.ast.body.items).toHaveLength(1);
	expect(sublist.rest).toHaveLength(1);
	expect(
		itemCommand(result.ast.body.items[0]).invocation.arguments,
	).toMatchObject([
		{
			raw: `\${#function_names[@]}`,
			parts: [
				{
					kind: "parameterExpansion",
					raw: `\${#function_names[@]}`,
				},
			],
		},
	]);
	expect(sublist.rest[0]?.operator.type).toBe("andIf");
	expect(sublist.rest[0]?.pipeline.first).toMatchObject({
		kind: "simpleCommand",
		invocation: {
			commandName: {
				value: "return",
			},
			arguments: [
				{
					raw: "1",
				},
			],
		},
	});
}

function checkSubstitution() {
	const result = parse("z.t.expect.reply $(dirname $(pwd))\n");
	const command = itemCommand(result.ast.body.items[0]);

	expect(result.diagnostics).toEqual([]);
	expect(command.invocation.arguments).toMatchObject([
		{
			raw: "$(dirname $(pwd))",
			parts: [
				{
					kind: "commandSubstitution",
					raw: "$(dirname $(pwd))",
				},
			],
		},
	]);
}

function checkSingleQuote() {
	const word = String.raw`pre'$a'"$b"`;
	const names = ["b"];

	const result = parse(`echo ${word}\n`);
	const argument = itemCommand(result.ast.body.items[0]).invocation
		.arguments[0];

	expect(result.diagnostics).toEqual([]);
	expect(argument.raw).toBe(word);
	expect(
		argument.parts.flatMap((part) =>
			part.kind === "variableReference" ? [part.name.value] : [],
		),
	).toEqual(names);
	expect(partsRaw(argument.parts)).toBe(word);
	expect(
		argument.parts
			.map((part) =>
				word.slice(
					part.range.start.offset - "echo ".length,
					part.range.end.offset - "echo ".length,
				),
			)
			.join(""),
	).toBe(word);
}
