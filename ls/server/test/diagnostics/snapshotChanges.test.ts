import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { workspaceDiagnostics } from "../../src/diagnostics/workspace";
import { createDiagnosticProject } from "./shellProject";

describe("refreshDiagnosticSnapshot", () => {
	describe("制御コメントと診断キャッシュを利用する場合", () => {
		changesCases();
		test(
			"構文・文書診断を分けて返し、書式診断をliteral内部へ適用しない",
			checkSyntax,
		);
	});
});

function changesCases() {
	test("workspaceレポートはopen versionと未保存ファイルを含み、削除済みの結果を空にする", () => {
		const project = createDiagnosticProject({ content: "greet one\n" });
		const report = workspaceDiagnostics({
			diagnostics: project.diagnostics,
			previousResultIds: [{ uri: "file:///removed.zsh", value: "old" }],
		});

		expect(
			report.items.find((item) => item.uri === project.textDocument.uri),
		).toMatchObject({
			version: 1,
			resultId: expect.any(String),
			items: expect.any(Array),
		});
		expect(
			report.items.find((item) => item.uri === project.definitionUri)?.version,
		).toBeNull();
		expect(
			report.items.find((item) => item.uri === "file:///removed.zsh")?.items,
		).toEqual([]);
	});

	test("CRLFの書式診断は改行を含まないLSP範囲を返す", () => {
		const project = createDiagnosticProject({ content: " \r\nprint x\r\n" });

		const diagnostics = validateTextDocument(project);

		expect(
			diagnostics.find((item) => item.code === "empty-line")?.range.end,
		).toEqual({
			line: 0,
			character: 1,
		});
	});
}

function checkSyntax() {
	const project = createDiagnosticProject({ content: 'print "unfinished\n' });

	const diagnostics = validateTextDocument(project);

	expect(diagnostics.some((item) => item.source === "z-ls/lexer")).toBe(true);
	const project2 = createDiagnosticProject({ content: "if true; then\n" });

	const diagnostics2 = validateTextDocument(project2);

	expect(diagnostics2.some((item) => item.source === "z-ls/parser")).toBe(true);
	const project3 = createDiagnosticProject({ content: 'print "a\n  \nb"\n' });

	const diagnostics3 = validateTextDocument(project3);

	expect(diagnostics3.filter((item) => item.code === "empty-line")).toEqual([]);
	const last = validateTextDocument(
		createDiagnosticProject({ content: "print x\nprint y" }),
	).find((item) => item.code === "final-newline");

	expect(last?.range.start).toEqual({ line: 1, character: 7 });
}
