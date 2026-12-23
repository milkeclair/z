import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("呼び出しの引数を診断する場合", () => {
		partialQuoteCases();
		quotedValueCases();
		aliasCases();
	});
});

function partialQuoteCases() {
	test("名前の途中に引用があっても照合する", () => {
		const argument = 'op"tion"=value';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("名前と値が別々に引用されても照合する", () => {
		const argument = '"option"="$value"';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function quotedValueCases() {
	test("値だけが引用された名前付き引数を数える", () => {
		const argument = 'option="value"';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("名前のエスケープを除いて照合する", () => {
		const argument = "op\\tion=value";

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function aliasCases() {
	test("別名の名前付き引数では不足を解消しない", () => {
		const argument = '"other=value"';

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

	test("数字から始まる名前を名前付き引数にしない", () => {
		const argument = '"9option=value"';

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
