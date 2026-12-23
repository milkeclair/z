import { describe, expect, test } from "vitest";
import { directivesOf } from "../../src/zshHydrator/directivesOf";
import { documentationOf } from "../../src/zshHydrator/documentationOf";
import { createZshFileHydration } from "../../src/zshHydrator/fileHydration";
import { hydrateAst } from "../../src/zshHydrator/hydrate";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";
import { locate } from "../../src/zshParser/ast/traversal/query";

describe("createZshFileHydration", () => {
	describe("一つのファイルへ情報を付加する場合", fileHydrationCases);
});

function fileHydrationCases() {
	test("タブで区切った引数コメントを元の範囲とともに付加する", () => {
		const source = "#\t$1: positional\n# $name?\t:\tnamed\nhelper() { : }\n";
		const result = createZshFileHydration({
			sourceFile: "x",
			file: "x",
			content: source,
		});
		const documentation = documentationOf(result.index.functions[0].definition);

		expect(result.diagnostics.hydrationDiagnostics).toEqual([]);
		expect(documentation?.sections.parameters).toMatchObject([
			{
				kind: "positionalParameterDoc",
				position: 1,
				annotation: { description: "positional" },
			},
			{
				kind: "namedParameterDoc",
				name: "name",
				annotation: { optional: true, description: "named" },
			},
		]);

		for (const parameter of documentation?.sections.parameters ?? []) {
			expect(
				source.slice(
					parameter.annotation.markerRange.start.offset,
					parameter.annotation.markerRange.end.offset,
				),
			).toBe(parameter.kind === "positionalParameterDoc" ? "$1" : "$name");
		}
	});

	test("ハッシュ直後がタブでも制御コメントを読む", () => {
		const comment = "#\tzls:\tignore\trule\tother";

		const source = comment + "\nhelper() { : }\n";
		const result = createZshFileHydration({
			sourceFile: "x",
			file: "x",
			content: source,
		});
		const directives = result.syntax.ast.comments.flatMap(directivesOf);

		expect(directives).toMatchObject([
			{
				action: {
					namespace: "zls",
					command: "ignore",
					arguments: [
						{ value: "rule", raw: "rule" },
						{ value: "other", raw: "other" },
					],
				},
			},
		]);

		for (const argument of directives[0]?.action.arguments ?? []) {
			expect(
				source.slice(argument.range.start.offset, argument.range.end.offset),
			).toBe(argument.raw);
		}
	});

	test("namespace直後がタブでも制御コメントを読む", () => {
		const comment = "# zls:\tignore\trule\tother";

		const source = comment + "\nhelper() { : }\n";
		const result = createZshFileHydration({
			sourceFile: "x",
			file: "x",
			content: source,
		});
		const directives = result.syntax.ast.comments.flatMap(directivesOf);

		expect(directives).toMatchObject([
			{
				action: {
					namespace: "zls",
					command: "ignore",
					arguments: [
						{ value: "rule", raw: "rule" },
						{ value: "other", raw: "other" },
					],
				},
			},
		]);

		for (const argument of directives[0]?.action.arguments ?? []) {
			expect(
				source.slice(argument.range.start.offset, argument.range.end.offset),
			).toBe(argument.raw);
		}
	});

	test("example内のインデントした見出しから節を切り替えない", () => {
		const source = [
			"# example:",
			"#   REPLY: example output",
			"#   $1: example argument",
			"#   zls: ignore example",
			"helper() { : }",
		].join("\n");
		const result = createZshFileHydration({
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
		const result = createZshFileHydration({
			sourceFile: "x",
			file: "x",
			content: "helper() { # zls: ignore\n",
		});

		expect(
			result.diagnostics.parserDiagnostics.map((item) => item.kind),
		).toEqual(["missingClosingBrace"]);
		expect(result.syntax.ast.comments.flatMap(directivesOf)).toHaveLength(1);
	});

	test("全関数名の定義を同じASTへの参照として保持する", () => {
		const result = createZshFileHydration({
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

		expect(result.diagnostics.lexerDiagnostics).toEqual([]);
		expect(result.diagnostics.parserDiagnostics).toEqual([]);
		expect(result.diagnostics.hydrationDiagnostics).toEqual([]);
		const definitions = findAll(result.syntax.ast, "functionDefinition");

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
		const comments = result.syntax.ast.comments;
		const example = comments.find((comment) =>
			comment.text.includes("ignore example"),
		);
		const real = comments.find((comment) =>
			comment.text.includes("ignore real"),
		);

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
	});

	test("再ハイドレーションで付加情報を重複させず入力ASTを変更しない", () => {
		const source = "# $1: value\nhelper() { : } # zls: ignore\n";
		const result = createZshFileHydration({
			sourceFile: "x",
			file: "x",
			content: source,
		});
		const again = hydrateAst(result.syntax.ast, source);

		expect(
			documentationOf(findAll(again, "functionDefinition")[0])?.sections
				.parameters,
		).toHaveLength(1);
		expect(again).toEqual(result.syntax.ast);
		const configured = hydrateAst(result.syntax.ast, source, {
			directiveNamespaces: ["custom"],
		});

		expect(configured.comments.flatMap(directivesOf)).toEqual([]);
		expect(result.syntax.ast.comments.flatMap(directivesOf)).toHaveLength(1);
	});

	test("文書の不完全な引数タグは構文診断と区別する", () => {
		const result = createZshFileHydration({
			sourceFile: "x",
			file: "x",
			content: "# $name? missing colon\nhelper() { : }\n",
		});

		expect(result.diagnostics.parserDiagnostics).toEqual([]);
		expect(result.diagnostics.hydrationDiagnostics).toMatchObject([
			{ kind: "invalidParameterDoc" },
		]);
	});

	test("登録したnamespaceだけを実コメントから解釈する", () => {
		const result = createZshFileHydration({
			sourceFile: "x",
			file: "x",
			content:
				'echo "# custom: ignore string"\n# prose custom: ignore\n# custom: ignore rule\n',
			options: { directiveNamespaces: ["custom"] },
		});

		expect(result.syntax.ast.comments.flatMap(directivesOf)).toMatchObject([
			{
				action: {
					namespace: "custom",
					command: "ignore",
					arguments: [{ value: "rule" }],
				},
			},
		]);
	});
}
