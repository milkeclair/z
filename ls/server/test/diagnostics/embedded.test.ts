import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { calls } from "./calls";
import { definitions } from "./definitions";
import { createDiagnosticProject } from "./embeddedFixture";
import { environment } from "./environment";

describe("analyzeEmbeddedCode", () => {
	describe("型アノテーションのあるコード引数を診断する場合", () => {
		codeCases();
		textCases();
		variablesCases();
	});
});

function codeCases() {
	test("一般名の関数のコード引数を診断し、元の文字列へrangeを返す", () => {
		const source = "run_code code='missing-command'\n";
		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([
			{
				code: "undefined-command",
				range: {
					start: { line: 0, character: source.indexOf("missing-command") },
					end: {
						line: 0,
						character:
							source.indexOf("missing-command") + "missing-command".length,
					},
				},
			},
		]);
	});

	test("文字列内の既知関数の必須引数も検証する", () => {
		const project = createDiagnosticProject("run_code code='needs'\n");

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([
			{ code: "missing-positional-argument" },
		]);
		const project2 = createDiagnosticProject("run_code code='needs value'\n");

		const diagnostics2 = validateTextDocument(project2);

		expect(calls(diagnostics2)).toEqual([]);
	});
}

function textCases() {
	test("通常の文字列と型アノテーションのない引数は診断しない", () => {
		const project = createDiagnosticProject("print 'missing-command'\n");

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toEqual([]);
		const project2 = createDiagnosticProject(
			"run_code code='missing-command'\n",
			'# $code: text\nrun_code() { print "$code" }\n',
		);

		const diagnostics2 = validateTextDocument(project2);

		expect(calls(diagnostics2)).toEqual([]);
	});

	test("許可された特殊値はコードへ変換しない", () => {
		const definition =
			"# $code [code | 'call_original']: commands\nrun_code() { print \"$code\" }\n";

		const project = createDiagnosticProject(
			"run_code code=call_original\n",
			definition,
		);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toEqual([]);
		const project2 = createDiagnosticProject(
			"run_code code='missing-command'\n",
			definition,
		);

		const diagnostics2 = validateTextDocument(project2);

		expect(calls(diagnostics2)).toHaveLength(1);
	});
}

function variablesCases() {
	test("外側の変数で内容が変わる文字列は保留する", () => {
		const project = createDiagnosticProject('run_code code="$commands"\n');

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toEqual([]);
		const project2 = createDiagnosticProject(
			'run_code code="missing-command $value"\n',
		);

		const diagnostics2 = validateTextDocument(project2);

		expect(calls(diagnostics2)).toEqual([]);
	});

	test("引数の型アノテーションの変更で未編集の呼び出しを再評価する", () => {
		const project = createDiagnosticProject(
			"run_code code='missing-command'\n",
			'# $code: text\nrun_code() { print "$code" }\n',
		);
		fs.writeFileSync(project.definitionFile, definitions);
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

		expect(
			calls(next.files.get(project.textDocument.uri)?.items ?? []),
		).toHaveLength(1);
	});
}
