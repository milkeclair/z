import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";
import { partsRaw } from "./wordFixture";

describe("Parser.parse", () => {
	describe("単語を解析する場合", () => {
		test("添字付き代入はprefixAssignmentとして読む", checkSubscript);
		redirectCases();
		test(
			"ネストしたparameter expansionは1つのwordとして読む",
			checkNestedParameter,
		);
	});
});

function checkSubscript() {
	const result = parse(
		"hash[name]=\"John\"\nz_completion_docs[z.example]=$'docs' # zls: ignore\n",
	);
	const first = itemCommand(result.ast.body.items[0]);
	const second = itemCommand(result.ast.body.items[1]);

	expect(result.diagnostics).toEqual([]);
	expect(first.invocation.commandName).toBeNull();
	expect(first.prefix.prefixAssignments).toMatchObject([
		{
			target: { name: { value: "hash" }, subscript: { raw: "name" } },
			operator: "=",
			value: {
				value: {
					raw: '"John"',
				},
			},
		},
	]);
	expect(second.invocation.commandName).toBeNull();
	expect(second.prefix.prefixAssignments).toMatchObject([
		{
			target: {
				name: { value: "z_completion_docs" },
				subscript: { raw: "z.example" },
			},
			operator: "=",
			value: {
				value: {
					raw: "$'docs'",
				},
			},
		},
	]);
}

function redirectCases() {
	test("fd付きredirectはargumentにしない", () => {
		const command = itemCommand(parse("echo ok 2>&1\n").ast.body.items[0]);

		expect(
			command.invocation.arguments.map((argument) => argument.raw),
		).toEqual(["ok"]);
		expect(command.invocation.redirects).toMatchObject([
			{
				operator: "2>&",
				target: {
					raw: "1",
				},
			},
		]);
	});

	test("配列代入内のcommentはsource textとしてrawに保持する", () => {
		const result = parse(
			"local order=(\n  var # var are used in fn\n  fn\n)\n",
		);
		const command = itemCommand(result.ast.body.items[0]);
		const assignment =
			command.semantic.role === "declaration"
				? command.semantic.declaration.assignments[0]
				: null;

		expect(result.ast.comments.map((comment) => comment.text)).toEqual([
			"# var are used in fn",
		]);
		expect(command.invocation.arguments[0].raw).toBe(
			"order=(\n  var # var are used in fn\n  fn\n)",
		);
		expect(partsRaw(command.invocation.arguments[0].parts)).toBe(
			"order=(\n  var # var are used in fn\n  fn\n)",
		);
		expect(assignment?.value?.value.raw).toBe(
			"(\n  var # var are used in fn\n  fn\n)",
		);
		expect(partsRaw(assignment?.value?.value.parts ?? [])).toBe(
			"(\n  var # var are used in fn\n  fn\n)",
		);
	});
}

function checkNestedParameter() {
	const result = parse(`export z_root=\${Z_ROOT:-\${\${(%):-%N}:A:h}}\n`);
	const command = itemCommand(result.ast.body.items[0]);

	expect(result.diagnostics).toEqual([]);
	expect(command.semantic).toMatchObject({
		role: "declaration",
		declaration: {
			assignments: [
				{
					target: { name: { value: "z_root" } },
					value: {
						value: {
							raw: `\${Z_ROOT:-\${\${(%):-%N}:A:h}}`,
							parts: [
								{
									kind: "parameterExpansion",
									raw: `\${Z_ROOT:-\${\${(%):-%N}:A:h}}`,
								},
							],
						},
					},
				},
			],
		},
	});
}
