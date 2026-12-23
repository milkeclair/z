import { describe, expect, test } from "vitest";
import { createDiagnosticProject } from "./contractCacheFixture";
import { parity } from "./parity";
import { refreshDefinition } from "./refreshDefinition";

describe("refreshDiagnosticSnapshot", () => {
	describe("関数の引数仕様を比較する場合", () => {
		namesCases();
		restCases();
		renameCases();
	});
});

function namesCases() {
	test("名前付き引数名の変更で呼び出し元を再診断する", () => {
		const before = '# $option: value\ngreet() { print "$option" }\n';
		const after = '# $other: value\ngreet() { print "$other" }\n';
		const caller = "greet option=value\n";

		const project = createDiagnosticProject(before, caller);
		const next = refreshDefinition({ project, text: after });

		expect(next.diagnostics.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(next.diagnostics.files.get(project.document.uri)?.resultId).not.toBe(
			project.diagnostics.files.get(project.document.uri)?.resultId,
		);
		parity(next);
	});

	test("引数種類の変更で呼び出し元を再診断する", () => {
		const before = '# $1: first\ngreet() { print "$1" }\n';
		const after = '# $option: value\ngreet() { print "$option" }\n';
		const caller = "greet one\n";

		const project = createDiagnosticProject(before, caller);
		const next = refreshDefinition({ project, text: after });

		expect(next.diagnostics.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(next.diagnostics.files.get(project.document.uri)?.resultId).not.toBe(
			project.diagnostics.files.get(project.document.uri)?.resultId,
		);
		parity(next);
	});
}

function restCases() {
	test("可変長引数の変更で呼び出し元を再診断する", () => {
		const before = '# $@: all\ngreet() { print "$@" }\n';
		const after = '# $*: all\ngreet() { print "$*" }\n';
		const caller = "greet\n";

		const project = createDiagnosticProject(before, caller);
		const next = refreshDefinition({ project, text: after });

		expect(next.diagnostics.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(next.diagnostics.files.get(project.document.uri)?.resultId).not.toBe(
			project.diagnostics.files.get(project.document.uri)?.resultId,
		);
		parity(next);
	});

	test("引数宣言の順序変更で呼び出し元を再診断する", () => {
		const before = '# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\n';
		const after = '# $2: second\n# $1: first\ngreet() { print "$1" "$2" }\n';
		const caller = "greet\n";

		const project = createDiagnosticProject(before, caller);
		const next = refreshDefinition({ project, text: after });

		expect(next.diagnostics.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(next.diagnostics.files.get(project.document.uri)?.resultId).not.toBe(
			project.diagnostics.files.get(project.document.uri)?.resultId,
		);
		parity(next);
	});
}

function renameCases() {
	test("関数名の変更で呼び出し元を再診断する", () => {
		const before = "greet() { : }\n";
		const after = "renamed() { : }\n";
		const caller = "greet\n";

		const project = createDiagnosticProject(before, caller);
		const next = refreshDefinition({ project, text: after });

		expect(next.diagnostics.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(next.diagnostics.files.get(project.document.uri)?.resultId).not.toBe(
			project.diagnostics.files.get(project.document.uri)?.resultId,
		);
		parity(next);
	});

	test("関数の追加で呼び出し元を再診断する", () => {
		const before = "";
		const after = "greet() { : }\n";
		const caller = "greet\n";

		const project = createDiagnosticProject(before, caller);
		const next = refreshDefinition({ project, text: after });

		expect(next.diagnostics.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(next.diagnostics.files.get(project.document.uri)?.resultId).not.toBe(
			project.diagnostics.files.get(project.document.uri)?.resultId,
		);
		parity(next);
	});
}
