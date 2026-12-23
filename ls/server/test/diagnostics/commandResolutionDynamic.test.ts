import { describe, expect, test } from "vitest";
import { emptyShellEnvironment } from "../../src/diagnostics/emptyShellEnvironment";
import { validateTextDocument } from "../../src/diagnostics/main";
import { definition } from "./definition";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("コマンド名を解決する場合", () => {
		dynamicCases();
	});
});

function dynamicCases() {
	test("動的なcommand wordやcwd依存の相対パスは未定義と断定しない", () => {
		for (const source of [
			"./fixture-elsewhere\n",
			"~/bin/fixture-elsewhere\n",
			"=fixture-command\n",
			"fixture-*\n",
		]) {
			const project = createDiagnosticProject({ content: source });

			const diagnostics = validateTextDocument(project);

			expect(semantic(diagnostics)).toEqual([]);
		}
	});

	test("環境取得失敗時も既知関数の診断を続け、未解決名をエラーと断定しない", () => {
		const project = createDiagnosticProject({
			content: "greet one\nfixture-unknown\n",
			definitions: definition,
			shell: emptyShellEnvironment(),
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "missing-positional-argument" },
		]);
	});
}
