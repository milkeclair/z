import { describe, expect, test, vi } from "vitest";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import * as calls from "../../src/diagnostics/calls";
import { createDiagnosticProject } from "./contractCacheFixture";
import { original } from "./original";
import { parity } from "./parity";
import { refreshDefinition } from "./refreshDefinition";

describe("refreshDiagnosticSnapshot", () => {
	describe("関数の引数仕様を比較する場合", () => {
		test(
			"本文編集で宣言位置が動いても未編集callerを再利用し、変更ファイルの使用状況は更新する",
			checkBody,
		);
		test(
			"説明文と位置の変更をhover/定義へ反映しながらcaller診断を再利用する",
			checkDescription,
		);
		positionsCases();
	});
});

function checkBody() {
	const project = createDiagnosticProject();
	const spy = vi.spyOn(calls, "analyzeCalls");
	const next = refreshDefinition({
		project,
		text: original.replace('print "$1" "$2"', ":"),
	});

	expect(next.snapshot.targets).not.toBe(project.snapshot.targets);
	expect(
		next.snapshot.targets.get("second")?.[0].location.nameNode.range.start
			.offset,
	).not.toBe(
		project.snapshot.targets.get("second")?.[0].location.nameNode.range.start
			.offset,
	);
	expect(spy).toHaveBeenCalledTimes(1);
	expect(next.diagnostics.files.get(project.document.uri)).toBe(
		project.diagnostics.files.get(project.document.uri),
	);
	expect(next.diagnostics.files.get(project.document.uri)?.resultId).toBe(
		project.diagnostics.files.get(project.document.uri)?.resultId,
	);
	expect(next.diagnostics.targets).toBe(next.snapshot.targets);
	expect(next.diagnostics.files.get(project.definition.uri)?.input.file).toBe(
		next.snapshot.hydrator.files.get("definitions.zsh"),
	);
	expect(
		next.diagnostics.files
			.get(project.definition.uri)
			?.items.filter((item) => item.code === "unused-argument"),
	).toHaveLength(2);
	parity(next);
}

function checkDescription() {
	const project = createDiagnosticProject();
	const next = refreshDefinition({
		project,
		text: original.replace(
			"# Original docs",
			"# Edited documentation\n# Additional explanation",
		),
	});

	expect(next.diagnostics.files.get(project.document.uri)).toBe(
		project.diagnostics.files.get(project.document.uri),
	);
	const documents = {
		get: (uri: string) =>
			uri === project.document.uri ? project.document : undefined,
	};
	const params = {
		textDocument: { uri: project.document.uri },
		position: { line: 0, character: 2 },
	};

	const hover = zHover({ params, documents, snapshot: next.snapshot });

	expect(hover).toMatchObject({
		contents: { value: expect.stringContaining("Edited documentation") },
	});
	const definition = zDefinition({
		params,
		documents,
		snapshot: next.snapshot,
	});

	const editedLine = 4;
	expect(definition?.range.start.line).toBe(editedLine);
	parity(next);
}

function positionsCases() {
	test("位置番号の変更で呼び出し元を再診断する", () => {
		const before = '# $1: first\ngreet() { print "$1" }\n';
		const after = '# $2: second\ngreet() { print "$2" }\n';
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

	test("必須から任意への変更で呼び出し元を再診断する", () => {
		const before = '# $2: second\ngreet() { print "$2" }\n';
		const after = '# $2?: second\ngreet() { print "$2" }\n';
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
