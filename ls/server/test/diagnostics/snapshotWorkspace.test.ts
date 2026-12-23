import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { validateTextDocument } from "../../src/diagnostics/main";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { environmentReference } from "./environmentReference";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("refreshDiagnosticSnapshot", () => {
	describe("制御コメントと診断キャッシュを利用する場合", () => {
		test("workspace外のmodule読み込みはその文書だけへ適用する", checkWorkspace);
		test(
			"workspace外の関数はその文書の診断に使い、projectへ混ぜない",
			checkLocalScope,
		);
		test(
			"calleeのドキュメント変更で未編集の呼び出しを再評価する",
			checkDocumentation,
		);
	});
});

function checkWorkspace() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject({
		content: "zpty\n",
		definitions: "",
	});
	const outside = TextDocument.create(
		pathToFileURL(path.join(path.dirname(project.root), "module-outside.zsh"))
			.href,
		"shellscript",
		1,
		"zmodload zsh/zpty\nzpty\n",
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.textDocument, outside],
		previous: project.snapshot,
	});
	const next = refreshDiagnosticSnapshot({ snapshot, environment });

	const diagnostics2 = validateTextDocument({
		diagnostics: next,
		textDocument: outside,
	});

	expect(semantic(diagnostics2)).toEqual([]);
	const diagnostics3 = validateTextDocument({
		diagnostics: next,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics3)).toMatchObject([{ code: "undefined-command" }]);
}

function checkLocalScope() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject({
		content: "fixture-outside-function\n",
	});
	const outside = TextDocument.create(
		pathToFileURL(path.join(path.dirname(project.root), "outside.zsh")).href,
		"shellscript",
		1,
		'# $1: value\nfixture-outside-function() { print "$1" }\nfixture-outside-function\n',
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [project.textDocument, outside],
		previous: project.snapshot,
	});
	const next = refreshDiagnosticSnapshot({ snapshot, environment });

	const diagnostics2 = validateTextDocument({
		diagnostics: next,
		textDocument: outside,
	});

	expect(semantic(diagnostics2)).toMatchObject([
		{ code: "missing-positional-argument" },
	]);
	const diagnostics3 = validateTextDocument({
		diagnostics: next,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics3)).toMatchObject([{ code: "undefined-command" }]);
}

function checkDocumentation() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject({ content: "greet one two\n" });
	const changed = TextDocument.create(
		project.definitionUri,
		"shellscript",
		1,
		'# $3: third\ngreet() { print "$3" }\n',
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
	const diagnostics2 = validateTextDocument({
		diagnostics: next,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics2)).toHaveLength(1);
}
