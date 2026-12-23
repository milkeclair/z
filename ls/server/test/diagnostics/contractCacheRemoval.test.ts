import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { environmentReference } from "./contractCacheEnvironmentReference";
import { createDiagnosticProject } from "./contractCacheFixture";
import { messages } from "./messages";
import { parity } from "./parity";
import { refreshDefinition } from "./refreshDefinition";

describe("refreshDiagnosticSnapshot", () => {
	describe("関数の引数仕様を比較する場合", () => {
		removalCases();
		test(
			"定義ファイルの移動でグローバル候補が変わる場合を検出する",
			checkRelocation,
		);
		test("引数仕様が同じでも候補URIの変更では再診断する", checkIdentical);
	});
});

function removalCases() {
	test("関数の削除で呼び出し元を再診断する", () => {
		const before = "greet() { : }\n";
		const after = "";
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

	test("同名定義の順序変更で解決先の引数仕様を再評価する", () => {
		const first = '# $1: first\ngreet() { print "$1" }\n';
		const second = '# $2: second\ngreet() { print "$2" }\n';
		const project = createDiagnosticProject(first + second);

		expect(messages(project, project.document.uri)).toEqual([]);
		const next = refreshDefinition({ project, text: second + first });

		expect(messages(next, project.document.uri)).toContain(
			"Missing required argument(s): $2",
		);
		parity(next);
	});
}

function checkRelocation() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject(
		'# $1: first\ngreet() { print "$1" }\n',
	);
	fs.writeFileSync(
		path.join(project.root, "later.zsh"),
		'# $2: second\ngreet() { print "$2" }\n',
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.document],
		previous: project.snapshot,
	});
	const diagnostics = refreshDiagnosticSnapshot({
		snapshot,
		environment,
		previous: project.diagnostics,
	});
	fs.renameSync(
		project.definition.filename,
		path.join(project.root, "z-last.zsh"),
	);
	const movedSnapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.document],
		previous: snapshot,
	});
	const moved = {
		snapshot: movedSnapshot,
		diagnostics: refreshDiagnosticSnapshot({
			snapshot: movedSnapshot,
			environment,
			previous: diagnostics,
		}),
	};

	expect(messages(moved, project.document.uri)).toContain(
		"Missing required argument(s): $2",
	);
	parity(moved);
}

function checkIdentical() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject();
	fs.renameSync(
		project.definition.filename,
		path.join(project.root, "moved.zsh"),
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.document],
		previous: project.snapshot,
	});
	const next = {
		snapshot,
		diagnostics: refreshDiagnosticSnapshot({
			snapshot,
			environment,
			previous: project.diagnostics,
		}),
	};

	expect(snapshot.targets.get("greet")?.[0].location.uri).not.toBe(
		project.snapshot.targets.get("greet")?.[0].location.uri,
	);
	expect(next.diagnostics.files.get(project.document.uri)).not.toBe(
		project.diagnostics.files.get(project.document.uri),
	);
	expect(messages(next, project.document.uri)).toEqual(
		messages(project, project.document.uri),
	);
	parity(next);
}
