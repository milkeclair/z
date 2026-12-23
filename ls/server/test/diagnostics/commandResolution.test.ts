import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("コマンド名を解決する場合", () => {
		builtinCases();
		autoloadCases();
		unknownCases();
	});
});

function builtinCases() {
	test("シェルのbuiltinを解決する", () => {
		const source = "print x\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("外部コマンドを解決する", () => {
		const source = "env\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("通常のaliasを解決する", () => {
		const source = "fixture-shell-alias\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("シェル関数を解決する", () => {
		const source = "fixture-shell-function\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function autoloadCases() {
	test("autoload関数を解決する", () => {
		const source = "fixture-shell-autoload\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("suffix aliasを解決する", () => {
		const source = "file.fixture_suffix\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("builtin修飾子の後のコマンドを解決する", () => {
		const source = "builtin print x\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("commandの照会対象を未定義として診断しない", () => {
		const source = "command -v fixture-missing-command\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function unknownCases() {
	test("一般名とz名の未定義コマンドを同じルールで診断する", () => {
		for (const command of ["fixture-missing-command", "z.fixture.missing"]) {
			const project = createDiagnosticProject({ content: command + "\n" });

			const diagnostics = validateTextDocument(project);

			expect(semantic(diagnostics)).toMatchObject([
				{ code: "undefined-command" },
			]);
		}
	});

	test("projectのalias・global/suffix alias・autoload宣言を解決する", () => {
		for (const source of [
			"alias fixture-local='print x'\nfixture-local\n",
			"alias -g FIXTURE_LOCAL='one two'\ngreet FIXTURE_LOCAL\n",
			"alias -s fixture_local=print\nfile.fixture_local\n",
			"autoload -Uz fixture-local-autoload\nfixture-local-autoload\n",
		]) {
			const project = createDiagnosticProject({ content: source });

			const diagnostics = validateTextDocument(project);

			expect(semantic(diagnostics)).toEqual([]);
		}
	});

	test("zsh/zptyのzptyを解決する", () => {
		const module = "zsh/zpty";
		const command = "zpty";

		const project = createDiagnosticProject({
			content: "zmodload " + module + "\n" + command + "\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}
