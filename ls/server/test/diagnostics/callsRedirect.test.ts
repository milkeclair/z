import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("呼び出しの引数を診断する場合", () => {
		redirectCases();
		expansionCases();
		arraysCases();
	});
});

function redirectCases() {
	test("リダイレクト先を引数に数えない", () => {
		const source = "greet one > two\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "missing-positional-argument" },
		]);
	});

	test("セミコロンの後のコマンドを引数に数えない", () => {
		const source = "greet one; print two\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "missing-positional-argument" },
		]);
	});

	test("論理積の後のコマンドを引数に数えない", () => {
		const source = "greet one && print two\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "missing-positional-argument" },
		]);
	});
}

function expansionCases() {
	test("引用されていない変数の展開数を保留する", () => {
		const source = "greet $values\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("全位置引数の展開数を保留する", () => {
		const source = 'greet "$@"\n';

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("globの展開数を保留する", () => {
		const source = "greet *\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("グローバルaliasの展開数を保留する", () => {
		const source = "greet FIXTURE_GLOBAL\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function arraysCases() {
	test("配列の展開数を保留する", () => {
		const source = 'greet "$' + '{array[@]}"\n';

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("引用したscalar展開は一つの引数として扱う", () => {
		const project = createDiagnosticProject({ content: 'greet "$value"\n' });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ message: "Missing required argument(s): $2" },
		]);
	});
}
