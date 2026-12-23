import { describe, expect, test } from "vitest";
import { directivesOf } from "../../src/zshHydrator/directivesOf";
import { documentationOf } from "../../src/zshHydrator/documentationOf";
import { createZshFileHydration } from "../../src/zshHydrator/fileHydration";
import { hydrateAst } from "../../src/zshHydrator/hydrate";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";

describe("createZshFileHydration", () => {
	describe("一つのファイルへ情報を付加する場合", () => {
		rehydrateCases();
		test("登録したnamespaceだけを実コメントから解釈する", checkDirectives);
	});
});

function rehydrateCases() {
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
}

function checkDirectives() {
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
}
