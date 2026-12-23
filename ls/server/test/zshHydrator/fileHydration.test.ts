import { describe, expect, test } from "vitest";
import { directivesOf } from "../../src/zshHydrator/directivesOf";
import { documentationOf } from "../../src/zshHydrator/documentationOf";
import { createZshFileHydration } from "../../src/zshHydrator/fileHydration";

describe("createZshFileHydration", () => {
	describe("一つのファイルへ情報を付加する場合", () => {
		test("タブで区切った引数コメントを元の範囲とともに付加する", checkSpacing);
		test("ハッシュ直後がタブでも制御コメントを読む", checkTabs);
		test("namespace直後がタブでも制御コメントを読む", checkNamespace);
	});
});

function checkSpacing() {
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
}

function checkTabs() {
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
}

function checkNamespace() {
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
}
