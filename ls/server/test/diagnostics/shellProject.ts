import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { readShellEnvironment } from "../../src/diagnostics/environment";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { createTemporaryDirectories } from "../support/tempDirectories";
import { definition } from "./definition";
import { environmentReference } from "./environmentReference";

const temporaryDirectories = createTemporaryDirectories();

const environmentRoot = fs.mkdtempSync(path.join(os.tmpdir(), "z-diag-shell-"));

beforeAll(async () => {
	fs.writeFileSync(
		path.join(environmentRoot, ".zshrc"),
		[
			"alias fixture-shell-alias='print value'",
			"alias -g FIXTURE_GLOBAL='one two'",
			"alias -s fixture_suffix=cat",
			"fixture-shell-function() { : }",
			"autoload -Uz fixture-shell-autoload",
		].join("\n"),
	);
	environmentReference.replace(
		await readShellEnvironment({
			env: { ...process.env, ZDOTDIR: environmentRoot },
		}),
	);

	expect(environmentReference.read().kind).toBe("available");
});

afterAll(() => fs.rmSync(environmentRoot, { recursive: true, force: true }));

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});

export function createDiagnosticProject({
	content,
	definitions = definition,
	shell = environmentReference.read(),
}: {
	readonly content: string;
	readonly definitions?: string;
	readonly shell?: ReturnType<typeof environmentReference.read>;
}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-diag-"));
	temporaryDirectories.track(root);
	const definitionUri = pathToFileURL(path.join(root, "definition.zsh")).href;
	fs.writeFileSync(path.join(root, "definition.zsh"), definitions);
	const document = TextDocument.create(
		pathToFileURL(path.join(root, "caller.zsh")).href,
		"shellscript",
		1,
		content,
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [document],
	});
	const diagnostics = refreshDiagnosticSnapshot({
		snapshot,
		environment: shell,
	});

	return {
		root,
		snapshot,
		diagnostics,
		textDocument: document,
		definitionUri,
	};
}
