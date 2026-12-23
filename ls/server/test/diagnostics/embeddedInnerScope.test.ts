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
		innerScopeCases();
		directivesCases();
		allowedCases();
	});
});

function innerScopeCases() {
	test("内側の関数・alias・zmodload宣言をそのコード内だけで解決する", () => {
		const source =
			"run_code code='inner() { : }; alias local_alias=print; zmodload zsh/zselect; inner; local_alias; zselect'\ninner\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([
			{
				code: "undefined-command",
				range: { start: { line: 1, character: 0 } },
			},
		]);
	});

	test("内側の構文エラーを元の文字列内へ返す", () => {
		const source = "run_code code='if true; then print ok'\n";
		const items = validateTextDocument(createDiagnosticProject(source)).filter(
			(item) => item.source === "z-ls/parser",
		);

		expect(items.length).toBeGreaterThan(0);
		expect(
			items.every(
				(item) =>
					item.range.start.line === 0 &&
					item.range.start.character >= source.indexOf("if"),
			),
		).toBe(true);
	});
}

function directivesCases() {
	test("内側のignoreを仮想行へ適用し、外側へ漏らさない", () => {
		const source =
			String.raw`run_code code=$'missing-one # zls: ignore\nmissing-two'` +
			"\nmissing-three\n";
		const items = calls(validateTextDocument(createDiagnosticProject(source)));

		expect(items.map((item) => item.message.split(" ")[0])).toEqual([
			"missing-two",
			"missing-three",
		]);
	});

	test("外側の制御コメントで同じ物理行のコード診断を抑制する", () => {
		const project = createDiagnosticProject(
			"run_code code='missing-command' # zls: ignore undefined-command\n",
		);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toEqual([]);
	});

	test("外側のコマンド置換は重複診断しない", () => {
		const source = 'run_code code="$(missing-command)"\n';

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toHaveLength(1);
	});
}

function allowedCases() {
	test("許可値の編集で未編集のコードを再診断する", () => {
		const project = createDiagnosticProject(
			"run_code code='call_original'\n",
			"# $code [code | 'call_original']: commands\nrun_code() { print \"$code\" }\n",
		);

		const diagnostics2 = validateTextDocument(project);

		expect(calls(diagnostics2)).toEqual([]);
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

	test("未編集のreportとfactsを再利用する", () => {
		const project = createDiagnosticProject(
			"run_code code='missing-command'\n",
		);

		expect(
			refreshDiagnosticSnapshot({
				snapshot: project.snapshot,
				environment,
				previous: project.diagnostics,
			}),
		).toBe(project.diagnostics);
	});
}
