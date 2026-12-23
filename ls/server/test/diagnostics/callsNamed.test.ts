import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("呼び出しの引数を診断する場合", () => {
		test("名前付き引数を静的なkeyから照合する", checkNamed);
		doubleQuotedCases();
		interpolatedCases();
	});
});

function checkNamed() {
	const doc = '# $option: value\ngreet() { print "$option" }\n';

	const project = createDiagnosticProject({
		content: 'greet option=""\n',
		definitions: doc,
	});

	const diagnostics = validateTextDocument(project);

	expect(semantic(diagnostics)).toEqual([]);
	const project2 = createDiagnosticProject({
		content: "greet option=\n",
		definitions: doc,
	});

	const diagnostics2 = validateTextDocument(project2);

	expect(semantic(diagnostics2)).toEqual([]);
	const project3 = createDiagnosticProject({
		content: 'greet "option=value"\n',
		definitions: doc,
	});

	const diagnostics3 = validateTextDocument(project3);

	expect(semantic(diagnostics3)).toEqual([]);
}

function doubleQuotedCases() {
	test("二重引用された名前付き引数を数える", () => {
		const argument = '"option=value with spaces"';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("二重引用された空の名前付き引数を数える", () => {
		const argument = '"option="';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function interpolatedCases() {
	test("二重引用された動的な値も同じ名前へ対応付ける", () => {
		const argument = '"option=$value"';

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("単引用された名前付き引数を数える", () => {
		const argument = "'option=value with spaces'";

		const doc = '# $option: value\ngreet() { print "$option" }\n';

		const project = createDiagnosticProject({
			content: "greet " + argument + "\n",
			definitions: doc,
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}
