import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { validateTextDocument } from "../../src/diagnostics/main";
import { workspaceDiagnostics } from "../../src/diagnostics/workspace";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { environmentReference } from "./environmentReference";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("refreshDiagnosticSnapshot", () => {
	describe("制御コメントと診断キャッシュを利用する場合", () => {
		test(
			"workspace外のaliasはその文書へ適用し、projectへ混ぜない",
			checkExternal,
		);
		test(
			"module読み込みの追加・削除で未編集の呼び出しも再評価する",
			checkModule,
		);
	});
});

function checkExternal() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject({
		content: "fixture-outside-alias\n",
	});
	const outside = TextDocument.create(
		pathToFileURL(path.join(path.dirname(project.root), "outside.zsh")).href,
		"shellscript",
		1,
		"alias fixture-outside-alias='print x'\nfixture-outside-alias\n",
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.textDocument, outside],
		previous: project.snapshot,
	});
	const next = refreshDiagnosticSnapshot({
		snapshot,
		environment,
		previous: project.diagnostics,
	});

	const diagnostics2 = validateTextDocument({
		diagnostics: next,
		textDocument: outside,
	});

	expect(semantic(diagnostics2)).toEqual([]);
	const diagnostics3 = validateTextDocument({
		diagnostics: next,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics3)).toHaveLength(1);
	expect(
		workspaceDiagnostics({ diagnostics: next }).items.some(
			(item) => item.uri === outside.uri,
		),
	).toBe(false);
}

function checkModule() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject({
		content: "zpty\n",
		definitions: "zmodload zsh/zpty\n",
	});

	const diagnostics2 = validateTextDocument(project);

	expect(semantic(diagnostics2)).toEqual([]);
	const changed = TextDocument.create(
		project.definitionUri,
		"shellscript",
		1,
		"",
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.textDocument, changed],
		previous: project.snapshot,
	});
	const next = refreshDiagnosticSnapshot({
		snapshot,
		environment,
		previous: project.diagnostics,
	});

	expect(next.files.get(project.textDocument.uri)?.facts).toBe(
		project.diagnostics.files.get(project.textDocument.uri)?.facts,
	);
	const diagnostics3 = validateTextDocument({
		diagnostics: next,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics3)).toMatchObject([{ code: "undefined-command" }]);
	checkRestoration({ project, snapshot, environment, next });
}

function checkRestoration({
	project,
	snapshot,
	environment,
	next,
}: {
	readonly project: ReturnType<typeof createDiagnosticProject>;
	readonly snapshot: ReturnType<typeof refreshFunctionSnapshot>;
	readonly environment: ReturnType<typeof environmentReference.read>;
	readonly next: ReturnType<typeof refreshDiagnosticSnapshot>;
}) {
	const restored = TextDocument.create(
		project.definitionUri,
		"shellscript",
		2,
		"zmodload zsh/zpty\n",
	);
	const restoredSnapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.textDocument, restored],
		previous: snapshot,
	});
	const checked = refreshDiagnosticSnapshot({
		snapshot: restoredSnapshot,
		environment,
		previous: next,
	});

	const diagnostics4 = validateTextDocument({
		diagnostics: checked,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics4)).toEqual([]);
}
