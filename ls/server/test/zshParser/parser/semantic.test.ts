import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("意味分類を解析する場合", () => {
		sourceCases();
		test("localはdeclarationのsemanticを持つ", checkDeclaration);
		builtinCases();
	});
});

function sourceCases() {
	test("sourceはsourceのsemanticを持つ", () => {
		const command = itemCommand(parse("source somefile\n").ast.body.items[0]);

		expect(command.semantic).toMatchObject({
			role: "source",
			source: {
				form: "source",
				target: {
					kind: "word",
					raw: "somefile",
				},
			},
		});
	});

	test("dotはsourceのsemanticを持つ", () => {
		const command = itemCommand(parse(". ./somefile\n").ast.body.items[0]);

		expect(command.semantic).toMatchObject({
			role: "source",
			source: {
				form: "dot",
				target: {
					raw: "./somefile",
				},
			},
		});
	});
}

function checkDeclaration() {
	const command = itemCommand(
		parse("local somevar=$other name\n").ast.body.items[0],
	);

	expect(command.invocation.arguments.map((argument) => argument.raw)).toEqual([
		"somevar=$other",
		"name",
	]);
	expect(command.semantic).toMatchObject({
		role: "declaration",
		declaration: {
			kind: "local",
			syntaxMode: "reservedWord",
			assignments: [
				{
					kind: "assign",
					target: {
						name: {
							value: "somevar",
						},
					},
					value: {
						value: {
							raw: "$other",
						},
					},
				},
			],
			names: [
				{
					value: "name",
				},
			],
		},
	});
}

function builtinCases() {
	test("builtin経由のtypesetはbuiltinInterfaceのdeclarationになる", () => {
		const command = itemCommand(
			parse("builtin typeset foo=bar\n").ast.body.items[0],
		);

		expect(
			command.prefix.precommandModifiers.map((modifier) => modifier.type),
		).toEqual(["builtin"]);
		expect(command.semantic).toMatchObject({
			role: "declaration",
			declaration: {
				kind: "typeset",
				syntaxMode: "builtinInterface",
			},
		});
	});

	test("command経由のtypesetはdeclarationにしない", () => {
		const command = itemCommand(
			parse("command typeset foo=bar\n").ast.body.items[0],
		);

		expect(
			command.prefix.precommandModifiers.map((modifier) => modifier.type),
		).toEqual(["command"]);
		expect(command.semantic).toEqual({ role: "normal" });
	});
}
