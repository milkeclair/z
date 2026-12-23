import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { validateTextDocument } from "../../src/diagnostics/main";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { environmentReference } from "./environmentReference";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("コマンド名を解決する場合", () => {
		test(
			"module builtinでもbuiltinとcommandの解決規則を維持する",
			checkDynamicModule,
		);
		test("引用されたalias名と明示modifierを区別する", checkQuotedAlias);
		test("絶対パス・workspaceからの相対パスは実行権限も確認する", checkPath);
	});
});

function checkDynamicModule() {
	const environment = environmentReference.read();

	const declaration = "zmodload zsh/zpty\n";

	const project = createDiagnosticProject({
		content: declaration + "builtin zpty\n",
	});

	const diagnostics = validateTextDocument(project);

	expect(semantic(diagnostics)).toEqual([]);
	const project2 = createDiagnosticProject({
		content: declaration + "command zpty\n",
	});

	const diagnostics2 = validateTextDocument(project2);

	expect(semantic(diagnostics2)).toMatchObject([{ code: "undefined-command" }]);

	if (environment.kind !== "available") {
		throw new Error("shell unavailable");
	}

	const project3 = createDiagnosticProject({
		content: declaration + "command zpty\n",
		definitions: "",
		shell: {
			...environment,
			commandBuiltins: true,
		},
	});

	const diagnostics3 = validateTextDocument(project3);

	expect(semantic(diagnostics3)).toEqual([]);
}

function checkQuotedAlias() {
	const project = createDiagnosticProject({
		content: "'fixture-shell-alias'\n",
	});

	const diagnostics = validateTextDocument(project);

	expect(semantic(diagnostics)).toMatchObject([{ code: "undefined-command" }]);
	const project2 = createDiagnosticProject({ content: "builtin greet\n" });

	const diagnostics2 = validateTextDocument(project2);

	expect(semantic(diagnostics2)).toMatchObject([{ code: "undefined-command" }]);
	const project3 = createDiagnosticProject({ content: "command greet\n" });

	const diagnostics3 = validateTextDocument(project3);

	expect(semantic(diagnostics3)).toMatchObject([{ code: "undefined-command" }]);
}

function checkPath() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject({ content: "./tool\n" });
	fs.writeFileSync(path.join(project.root, "tool"), "#!/bin/sh\nexit 0\n", {
		mode: 0o755,
	});
	const next = refreshDiagnosticSnapshot({
		snapshot: project.snapshot,
		environment,
	});

	const diagnostics2 = validateTextDocument({
		diagnostics: next,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics2)).toEqual([]);
	const nonExecutableMode = 0o644;
	fs.chmodSync(path.join(project.root, "tool"), nonExecutableMode);
	const unavailable = refreshDiagnosticSnapshot({
		snapshot: project.snapshot,
		environment,
	});

	const diagnostics3 = validateTextDocument({
		diagnostics: unavailable,
		textDocument: project.textDocument,
	});

	expect(semantic(diagnostics3)).toEqual([]);
	const absolute = TextDocument.create(
		project.textDocument.uri,
		"shellscript",
		2,
		path.join(project.root, "tool") + "\n",
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [absolute],
		previous: project.snapshot,
	});
	const checked = refreshDiagnosticSnapshot({ snapshot, environment });

	const diagnostics4 = validateTextDocument({
		diagnostics: checked,
		textDocument: absolute,
	});

	expect(semantic(diagnostics4)).toMatchObject([{ code: "undefined-command" }]);
}
