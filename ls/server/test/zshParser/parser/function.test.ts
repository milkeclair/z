import { describe, expect, test } from "vitest";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("関数の本体を解析する場合", bodyCases);
	describe("関数の直後にリダイレクトがある場合", redirectCases);
	describe("関数定義と同じ行にコメントがある場合", inlineCases);
	describe("関数定義の前にコメントがある場合", leadingCases);
});

function bodyCases() {
	test("関数定義のbodyはcommandも持てる", () => {
		const command = commandFromItem(parse("foo() echo hi\n").ast.body.items[0]);

		expect(command).toMatchObject({
			kind: "functionDefinition",
			body: {
				kind: "simpleCommand",
				invocation: {
					commandName: {
						value: "echo",
					},
				},
			},
		});
	});

	test("関数内の空配列代入を関数定義と誤認しない", () => {
		const result = parse("foo() {\n  values=()\n}\n");
		const command = commandFromItem(result.ast.body.items[0]);
		expect(result.diagnostics).toEqual([]);

		if (
			command.kind !== "functionDefinition" ||
			command.body.kind !== "groupCommand"
		) {
			throw new Error("関数の本体がグループではありません");
		}

		expect(itemCommand(command.body.body.items[0])).toMatchObject({
			prefix: {
				prefixAssignments: [
					{
						target: { name: { value: "values" } },
						value: { value: { raw: "()" } },
					},
				],
			},
			invocation: { commandName: null },
		});
	});

	test("bodyがない関数定義はdiagnosticsを返す", () => {
		const result = parse("foo()\n");
		const command = commandFromItem(result.ast.body.items[0]);

		expect(command).toMatchObject({
			kind: "functionDefinition",
			body: {
				kind: "unknown",
				reason: "missingFunctionBody",
			},
		});
		expect(result.diagnostics).toMatchObject([
			{
				kind: "missingFunctionBody",
			},
		]);
	});
}

function redirectCases() {
	test("関数定義後のredirectはpostBodyRedirectsに入る", () => {
		const command = commandFromItem(
			parse("foo() { echo hi } > out\n").ast.body.items[0],
		);

		expect(command).toMatchObject({
			kind: "functionDefinition",
			postBodyRedirects: [
				{
					operator: ">",
					target: {
						raw: "out",
					},
				},
			],
		});
	});

	test("改行後のredirectは関数定義のpostBodyRedirectsに入れない", () => {
		const result = parse("foo() { echo hi }\n> out\n");
		const command = commandFromItem(result.ast.body.items[0]);

		expect(command).toMatchObject({
			kind: "functionDefinition",
			postBodyRedirects: [],
		});
		expect(result.ast.body.items).toHaveLength(2);
	});
}

function inlineCases() {
	test("関数定義後のinline commentはfunctionDefinitionのrangeに含めない", () => {
		const source = "foo() { echo hi } # zls: ignore\n";
		const result = parse(source);
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.comments.map((comment) => comment.text)).toEqual([
			"# zls: ignore",
		]);
		expect(command).toMatchObject({
			kind: "functionDefinition",
			header: { leadingDoc: null },
			range: {
				end: {
					offset: "foo() { echo hi }".length,
				},
			},
		});
	});
}

function leadingCases() {
	test("関数直前の連続commentはDocBlockとして接続する", () => {
		const command = commandFromItem(
			parse("# one\n# two\nfoo() { echo hi }\n").ast.body.items[0],
		);

		expect(command).toMatchObject({
			kind: "functionDefinition",
			header: {
				leadingDoc: {
					kind: "docBlock",
					comments: [
						{
							text: "# one",
						},
						{
							text: "# two",
						},
					],
				},
			},
		});
	});

	test("空行を挟んだcommentはDocBlockにしない", () => {
		const command = commandFromItem(
			parse("# one\n\nfoo() { echo hi }\n").ast.body.items[0],
		);

		expect(command).toMatchObject({
			kind: "functionDefinition",
			header: { leadingDoc: null },
		});
	});
}
