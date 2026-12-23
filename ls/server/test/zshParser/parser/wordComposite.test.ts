import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("単語を解析する場合", () => {
		test("複数tokenの展開構文を1つのwordとして読む", checkComposite);
		test(
			"single quoteとbackslashでquotedされた$は変数参照にしない",
			checkQuote,
		);
		test("位置パラメータと特殊パラメータは展開partとして読む", checkPositions);
	});
});

function checkComposite() {
	const command = itemCommand(
		parse(`echo \${foo} $(bar) $((1+2)) a\${foo}b\n`).ast.body.items[0],
	);

	expect(
		command.invocation.arguments.map((argument) => ({
			raw: argument.raw,
			parts: argument.parts.map((part) => part.kind),
		})),
	).toEqual([
		{
			raw: `\${foo}`,
			parts: ["parameterExpansion"],
		},
		{
			raw: "$(bar)",
			parts: ["commandSubstitution"],
		},
		{
			raw: "$((1+2))",
			parts: ["arithmeticExpansion"],
		},
		{
			raw: `a\${foo}b`,
			parts: ["stringLiteral", "parameterExpansion", "stringLiteral"],
		},
	]);
}

function checkQuote() {
	const command = itemCommand(
		parse("echo '$foo' \\$bar \"$baz\"\n").ast.body.items[0],
	);

	expect(
		command.invocation.arguments.map((argument) => ({
			raw: argument.raw,
			parts: argument.parts.map((part) => part.kind),
		})),
	).toEqual([
		{
			raw: "'$foo'",
			parts: ["stringLiteral"],
		},
		{
			raw: "\\$bar",
			parts: ["stringLiteral"],
		},
		{
			raw: '"$baz"',
			parts: ["stringLiteral", "variableReference", "stringLiteral"],
		},
	]);
}

function checkPositions() {
	const command = itemCommand(
		parse('echo function_name=$1 "$@" $? $! $$ $# $#args\n').ast.body.items[0],
	);

	expect(
		command.invocation.arguments.map((argument) => ({
			raw: argument.raw,
			parts: argument.parts.map((part) => part.kind),
		})),
	).toEqual([
		{
			raw: "function_name=$1",
			parts: ["stringLiteral", "parameterExpansion"],
		},
		{
			raw: '"$@"',
			parts: ["stringLiteral", "parameterExpansion", "stringLiteral"],
		},
		{
			raw: "$?",
			parts: ["parameterExpansion"],
		},
		{
			raw: "$!",
			parts: ["parameterExpansion"],
		},
		{
			raw: "$$",
			parts: ["parameterExpansion"],
		},
		{
			raw: "$#",
			parts: ["parameterExpansion"],
		},
		{
			raw: "$#args",
			parts: ["parameterExpansion"],
		},
	]);
}
