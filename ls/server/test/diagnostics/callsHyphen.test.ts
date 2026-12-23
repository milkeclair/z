import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("呼び出しの引数を診断する場合", () => {
		hyphenCases();
		quotedNameCases();
	});
});

function hyphenCases() {
	test("ハイフンを含む別名では不足を解消しない", () => {
		const argument = '"option-extra=value"';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{
				code: "missing-named-argument",
				message: "Missing required named argument: option",
			},
		]);
	});

	test("等号のない単語では不足を解消しない", () => {
		const argument = '"option"';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{
				code: "missing-named-argument",
				message: "Missing required named argument: option",
			},
		]);
	});
}

function quotedNameCases() {
	test("引用した名前付き引数を位置引数へ数えない", () => {
		const doc =
			'# $1: first\n# $option: value\ngreet() { print "$1" "$option" }\n';

		const project = createDiagnosticProject({
			content: 'greet "option=value"\n',
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{
				code: "missing-positional-argument",
				message: "Missing required argument(s): $1",
			},
		]);
		const project2 = createDiagnosticProject({
			content: 'greet "option=$value" first\n',
			definitions: doc,
		});

		const diagnostics2 = validateTextDocument(project2);

		expect(semantic(diagnostics2)).toEqual([]);
	});

	test("失敗ログの実例を名前付き引数として認識する", () => {
		const doc =
			'# $message: error message\nz.t._log.failure.handle() { print "$message" }\n';
		const source =
			'z.t._log.failure.handle "message=failed: expected [ $expect_display ] but got [ $actual_display ]"\n';

		const project = createDiagnosticProject({
			content: source,
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}
