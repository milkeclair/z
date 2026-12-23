import { describe, expect, test } from "vitest";
import { emptyShellEnvironment } from "../../src/diagnostics/emptyShellEnvironment";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { createDiagnosticProject } from "./contractCacheFixture";
import { messages } from "./messages";
import { original } from "./original";
import { parity } from "./parity";
import { refreshDefinition } from "./refreshDefinition";

describe("refreshDiagnosticSnapshot", () => {
	describe("関数の引数仕様を比較する場合", () => {
		aliasesCases();
		test(
			"引数仕様を変えて元に戻してもfresh結果と一致し、過去targetsを保持しない",
			checkSignature,
		);
	});
});

function aliasesCases() {
	test("alias/autoloadコンテキストの変化を再診断へ反映する", () => {
		const project = createDiagnosticProject();
		const alias = refreshDefinition({
			project,
			text: "alias greet='print value'\n" + original,
		});

		expect(alias.diagnostics.context).not.toBe(project.diagnostics.context);
		expect(alias.diagnostics.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(messages(alias, project.document.uri)).toEqual([]);
		parity(alias);
		const unknown = createDiagnosticProject(
			"greet() { : }\n",
			"cache_future_autoload\n",
		);
		const autoload = refreshDefinition({
			project: unknown,
			text: "autoload -Uz cache_future_autoload\ngreet() { : }\n",
		});

		expect(messages(unknown, unknown.document.uri)).toContain(
			"cache_future_autoload is not defined in the project or shell environment.",
		);
		expect(messages(autoload, unknown.document.uri)).toEqual([]);
		parity(autoload);
	});

	test("実行環境が変われば同一targetsでも再診断する", () => {
		const project = createDiagnosticProject("", "cache_unknown_command\n");
		const next = refreshDiagnosticSnapshot({
			snapshot: project.snapshot,
			environment: emptyShellEnvironment(),
			previous: project.diagnostics,
		});

		expect(next.files.get(project.document.uri)).not.toBe(
			project.diagnostics.files.get(project.document.uri),
		);
		expect(next.files.get(project.document.uri)?.items).toEqual([]);
	});
}

function checkSignature() {
	const project = createDiagnosticProject();
	const changed = refreshDefinition({
		project,
		text: original.replace("$2: second", "$2?: second"),
	});
	const restored = refreshDefinition({
		project,
		text: original,
		previous: changed,
		version: 2,
	});

	expect(messages(restored, project.document.uri)).toEqual(
		messages(project, project.document.uri),
	);
	expect(restored.diagnostics.targets).toBe(restored.snapshot.targets);
	expect(restored.diagnostics.targets).not.toBe(project.snapshot.targets);
	parity(changed);
	parity(restored);
}
