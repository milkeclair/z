import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { validateTextDocument } from "../../src/diagnostics/main";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { calls } from "./calls";
import { definitions } from "./definitions";
import { createDiagnosticProject } from "./embeddedFixture";
import { environment } from "./environment";

describe("analyzeEmbeddedCode", () => {
	describe("型アノテーションのあるコード引数を診断する場合", () => {
		test("重複した許可値を変更しても正しく再評価する", checkDuplicate);
		externalCases();
		expansionCases();
	});
});

function checkDuplicate() {
	const project = createDiagnosticProject(
		"run_code code='new_value'\n",
		"# $code [code | 'old' | 'old']: commands\nrun_code() { print \"$code\" }\n",
	);

	const diagnostics2 = validateTextDocument(project);

	expect(calls(diagnostics2)).toHaveLength(1);
	fs.writeFileSync(
		project.definitionFile,
		"# $code [code | 'old' | 'new_value']: commands\nrun_code() { print \"$code\" }\n",
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.textDocument],
		previous: project.snapshot,
	});
	const next = refreshDiagnosticSnapshot({
		snapshot,
		environment,
		previous: project.diagnostics,
	});

	expect(calls(next.files.get(project.textDocument.uri)?.items ?? [])).toEqual(
		[],
	);
}

function externalCases() {
	test("外部文書のreceiverと内側の関数スコープを解決する", () => {
		const project = createDiagnosticProject("");
		const text = definitions + "run_code code='missing-command'\n";
		const document = TextDocument.create(
			pathToFileURL(path.join(path.dirname(project.root), "outside-code.zsh"))
				.href,
			"shellscript",
			1,
			text,
		);
		const snapshot = refreshFunctionSnapshot({
			projectRoot: project.root,
			documents: [project.textDocument, document],
			previous: project.snapshot,
		});
		const next = refreshDiagnosticSnapshot({ snapshot, environment });

		expect(calls(next.files.get(document.uri)?.items ?? [])).toMatchObject([
			{ code: "undefined-command" },
		]);
	});

	test("内側の関数が引数契約を持つ場合も診断する", () => {
		const source =
			"run_code code='# $1: value\ninner() { print \"$1\" }; inner'\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([
			{ code: "missing-positional-argument" },
		]);
	});
}

function expansionCases() {
	test("展開で位置が不明でも名前付きコードは見つける", () => {
		const project = createDiagnosticProject(
			"run_code $@ code='missing-command'\n",
		);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toHaveLength(1);
		const positional = '# $2 [code]: commands\nrun_code() { print "$2" }\n';

		const project2 = createDiagnosticProject(
			"run_code $@ 'missing-command'\n",
			positional,
		);

		const diagnostics2 = validateTextDocument(project2);

		expect(calls(diagnostics2)).toEqual([]);
	});

	test("絵文字より後の位置をUTF-16として返す", () => {
		const source = "print 😀; run_code code='missing-command'\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)[0]?.range.start.character).toBe(
			source.indexOf("missing-command"),
		);
	});

	test("command modifierでは関数のコード引数として扱わない", () => {
		const items = calls(
			validateTextDocument(
				createDiagnosticProject("command run_code code='missing-command'\n"),
			),
		);

		expect(items).toHaveLength(1);
		expect(items[0].message.startsWith("run_code ")).toBe(true);
	});
}
