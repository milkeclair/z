import { describe, expect, test } from "vitest";
import { directivesOf } from "../../src/zshHydrator/directivesOf";
import { documentationOf } from "../../src/zshHydrator/documentationOf";
import { hydrateFile } from "../../src/zshHydrator/fileHydration";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";
import { locate } from "../../src/zshParser/ast/traversal/query";

describe("hydrateFile", () => {
	describe("一つのファイルへ情報を付加する場合", () => {
		exampleCases();
		test("全関数名の定義を同じASTへの参照として保持する", checkDefinitions);
	});
});

function exampleCases() {
	test("example内のインデントした見出しから節を切り替えない", () => {
		const source = [
			"# example:",
			"#   REPLY: example output",
			"#   $1: example argument",
			"#   zls: ignore example",
			"helper() { : }",
		].join("\n");
		const result = hydrateFile({
			sourceFile: "x",
			file: "x",
			content: source,
		});
		const documentation = documentationOf(result.index.functions[0].definition);

		expect(documentation?.sections.parameters).toEqual([]);
		expect(documentation?.sections.reply).toBeNull();
		expect(documentation?.sections.examples[0].text).toContain(
			"REPLY: example output",
		);
		expect(result.syntax.ast.comments.flatMap(directivesOf)).toEqual([]);
	});

	test("制御コメントを付加しても構文診断を抑制しない", () => {
		const result = hydrateFile({
			sourceFile: "x",
			file: "x",
			content: "helper() { # zls: ignore\n",
		});

		expect(
			result.diagnostics.parserDiagnostics.map((item) => item.kind),
		).toEqual(["missingClosingBrace"]);
		expect(result.syntax.ast.comments.flatMap(directivesOf)).toHaveLength(1);
	});
}

function checkDefinitions() {
	const result = documentedFile();

	expect(result.diagnostics.lexerDiagnostics).toEqual([]);
	expect(result.diagnostics.parserDiagnostics).toEqual([]);
	expect(result.diagnostics.hydrationDiagnostics).toEqual([]);
	const definitions = findAll({
		root: result.syntax.ast,
		kind: "functionDefinition",
	});

	expect(result.index.functions.map((fn) => fn.name)).toEqual([
		"helper",
		"other",
	]);
	expect(result.index.functions[0].definition).toBe(definitions[0]);
	expect(result.index.functions[1].definition).toBe(definitions[1]);
	const documentation = documentationOf(definitions[0]);

	expect(documentation?.sections.parameters).toMatchObject([
		{
			kind: "positionalParameterDoc",
			position: 1,
			annotation: { description: "file path", optional: false },
		},
		{
			kind: "namedParameterDoc",
			name: "verbose",
			annotation: { description: "verbose mode", optional: true },
		},
		{
			kind: "restParameterDoc",
			parameter: "@",
			annotation: { description: "remaining arguments", optional: false },
		},
	]);
	expect(documentation?.sections.reply?.text).toBe("result");
	expect(documentation?.sections.returns?.text).toBe("0|1");
	expect(documentation?.sections.examples[0].text).toContain(
		"$2: example only",
	);
	checkDirectives(result, definitions);
}

function documentedFile() {
	const result = hydrateFile({
		sourceFile: "/project/sample.zsh",
		file: "sample.zsh",
		content: [
			"# helper description",
			"# $1: file path",
			"# $verbose?: verbose mode",
			"# $@: remaining arguments",
			"# REPLY: result",
			"# return: 0|1",
			"# example:",
			"#  helper x",
			"# $2: example only",
			"# zls: ignore example",
			'helper() { echo "$1" }',
			"# zls: ignore real",
			"if true; then other() { : }; fi",
			"",
		].join("\n"),
	});

	return result;
}

function checkDirectives(
	result: ReturnType<typeof hydrateFile>,
	definitions: readonly import("../../src/zshParser/ast").FunctionDefinitionNode[],
) {
	const comments = result.syntax.ast.comments;
	const example = comments.find((comment) =>
		comment.text.includes("ignore example"),
	);
	const real = comments.find((comment) => comment.text.includes("ignore real"));

	expect(example && directivesOf(example)).toEqual([]);
	expect(real && directivesOf(real)).toMatchObject([
		{
			action: {
				namespace: "zls",
				command: "ignore",
				arguments: [{ value: "real" }],
			},
		},
	]);
	const first = definitions[0].header.leadingDoc?.comments[0];

	expect(first).toBe(comments[0]);
	const location = locate(
		result.index.query,
		comments[0].range.start.offset + 2,
	);

	expect(location).toMatchObject({
		kind: "comment",
		target: definitions[0],
	});
}
