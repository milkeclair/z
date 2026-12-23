import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { calls } from "./calls";
import { createDiagnosticProject } from "./embeddedFixture";

describe("analyzeEmbeddedCode", () => {
	describe("型アノテーションのあるコード引数を診断する場合", () => {
		namedCases();
		restCases();
		unicodeCases();
	});
});

function namedCases() {
	test("単引用された名前付きコード引数を診断する", () => {
		const source = "run_code 'code=missing-command'\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([{ code: "undefined-command" }]);
	});

	test("二重引用された名前付きコード引数を診断する", () => {
		const source = 'run_code "code=missing-command"\n';

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([{ code: "undefined-command" }]);
	});

	test("名前の途中に引用があるコード引数を診断する", () => {
		const source = "run_code co'de'='missing-command'\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([{ code: "undefined-command" }]);
	});
}

function restCases() {
	test("位置引数とrest引数のコード型を扱う", () => {
		const positional = '# $1 [code]: commands\nrun_code() { print "$1" }\n';

		const project = createDiagnosticProject(
			"run_code 'missing-command'\n",
			positional,
		);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toHaveLength(1);
		const rest = '# $@ [code]: commands\nrun_code() { print "$@" }\n';

		const project2 = createDiagnosticProject(
			"run_code 'missing-one' 'missing-two'\n",
			rest,
		);

		const diagnostics2 = validateTextDocument(project2);

		expect(calls(diagnostics2)).toHaveLength(2);
	});

	test("ANSI escapeのコマンド位置を元のescape範囲へ戻す", () => {
		const source =
			String.raw`run_code code=$'print ok\n\x6dissing-command'` + "\n";
		const item = calls(
			validateTextDocument(createDiagnosticProject(source)),
		)[0];

		expect(item?.code).toBe("undefined-command");
		expect(item?.range).toEqual({
			start: { line: 0, character: source.indexOf(String.raw`\x6dissing`) },
			end: {
				line: 0,
				character:
					source.indexOf(String.raw`\x6dissing`) +
					String.raw`\x6dissing-command`.length,
			},
		});
	});
}

function unicodeCases() {
	test("CRLFと日本語を含む物理行の位置を保持する", () => {
		const source = "run_code code='print 日本\r\n  missing-command'\r\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([
			{
				range: {
					start: { line: 1, character: 2 },
					end: { line: 1, character: 17 },
				},
			},
		]);
	});

	test("入れ子のコード文字列も元のfileへ診断を返す", () => {
		const source = "run_code code=\"run_code code='missing-command'\"\n";

		const project = createDiagnosticProject(source);

		const diagnostics = validateTextDocument(project);

		expect(calls(diagnostics)).toMatchObject([
			{
				code: "undefined-command",
				range: {
					start: { line: 0, character: source.indexOf("missing-command") },
				},
			},
		]);
	});
}
