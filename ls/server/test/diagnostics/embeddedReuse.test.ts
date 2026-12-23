import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { validateTextDocument } from "../../src/diagnostics/main";
import { analyzeEmbeddedCode } from "../../src/embeddedCode";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { Lexer } from "../../src/zshParser/lexer";
import { createDiagnosticProject } from "./embeddedFixture";
import { environment } from "./environment";

describe("analyzeEmbeddedCode", () => {
	describe("型アノテーションのあるコード引数を診断する場合", () => {
		reuseCases();
		budgetCases();
		test("コマンド文字列を実行しない", checkExecution);
	});
});

function reuseCases() {
	test("変更がなければコードを再parseしない", () => {
		const project = createDiagnosticProject(
			"run_code code='missing-command'\n",
		);
		const spy = vi.spyOn(Lexer, "tokenize");

		expect(
			refreshDiagnosticSnapshot({
				snapshot: project.snapshot,
				environment,
				previous: project.diagnostics,
			}),
		).toBe(project.diagnostics);
		expect(spy).not.toHaveBeenCalled();
	});

	test("入れ子の深さ上限で解析を止める", () => {
		const limits = { maxDepth: 0 };

		const project = createDiagnosticProject(
			"run_code code='missing-command'\n",
		);
		const report = project.diagnostics.files.get(project.textDocument.uri);

		if (!report) {
			throw new Error("caller report expected");
		}

		const spy = vi.spyOn(Lexer, "tokenize");
		const items = analyzeEmbeddedCode({
			snapshot: project.snapshot,
			file: report.input.file,
			calls: report.facts.calls,
			context: project.diagnostics.context,
			limits,
		}).diagnostics;

		expect(items).toMatchObject([{ code: "embedded-analysis-limit" }]);
		expect(spy).not.toHaveBeenCalled();
	});
}

function budgetCases() {
	test("解析文字数の上限で解析を止める", () => {
		const limits = { maxText: 4 };

		const project = createDiagnosticProject(
			"run_code code='missing-command'\n",
		);
		const report = project.diagnostics.files.get(project.textDocument.uri);

		if (!report) {
			throw new Error("caller report expected");
		}

		const spy = vi.spyOn(Lexer, "tokenize");
		const items = analyzeEmbeddedCode({
			snapshot: project.snapshot,
			file: report.input.file,
			calls: report.facts.calls,
			context: project.diagnostics.context,
			limits,
		}).diagnostics;

		expect(items).toMatchObject([{ code: "embedded-analysis-limit" }]);
		expect(spy).not.toHaveBeenCalled();
	});

	test("コード内のドキュメント診断も元の位置へ返す", () => {
		const source = "run_code code='# $1 [unknown]: value\ninner() { : }'\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(diagnostics).toMatchObject([
			{ code: "invalidParameterDoc", source: "z-ls/documentation" },
		]);
	});
}

function checkExecution() {
	const project = createDiagnosticProject("");
	const marker = path.join(project.root, "never-created");
	const document = TextDocument.create(
		project.textDocument.uri,
		"shellscript",
		2,
		"run_code code='print changed > " + marker + "'\n",
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [document],
		previous: project.snapshot,
	});
	refreshDiagnosticSnapshot({
		snapshot,
		environment,
		previous: project.diagnostics,
	});

	expect(fs.existsSync(marker)).toBe(false);
}
