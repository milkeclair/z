import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { emptyShellEnvironment } from "../../src/diagnostics/emptyShellEnvironment";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { createTemporaryDirectories } from "../support/tempDirectories";

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});

const definitions = [
	"# $code? [code | 'noop']: commands",
	"run_code() { : }",
	"# Greeting",
	"# $1: value",
	"greet() { : }",
	"function 'hello world' { : }",
	"",
].join("\n");

export function createTestProject({
	source,
	outside = false,
	extraDefinitions = [],
}: {
	readonly source: string;
	readonly outside?: boolean;
	readonly extraDefinitions?: readonly string[];
}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-code-provider-"));
	temporaryDirectories.track(root);
	const definitionUri = pathToFileURL(path.join(root, "definition.zsh")).href;
	fs.writeFileSync(
		path.join(root, "definition.zsh"),
		definitions + extraDefinitions.join("\n"),
	);
	const offset = source.indexOf("¦");

	if (offset < 0) {
		throw new Error("cursor required");
	}

	const sourceFile = outside
		? path.join(path.dirname(root), path.basename(root) + "-outside.zsh")
		: path.join(root, "caller.zsh");
	const document = TextDocument.create(
		pathToFileURL(sourceFile).href,
		"shellscript",
		1,
		source.replace("¦", ""),
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [document],
	});
	const diagnostics = refreshDiagnosticSnapshot({
		snapshot,
		environment: emptyShellEnvironment(),
	});
	const programs = diagnostics.files.get(document.uri)?.codePrograms ?? [];

	const documents = {
		get: (uri: string) => (uri === document.uri ? document : undefined),
	};
	const params = {
		textDocument: { uri: document.uri },
		position: document.positionAt(offset),
	};

	return {
		document,
		definitionUri,
		request: {
			snapshot,
			params,
			documents,
			showPrivateFunctions: true,
			programs,
		},
	};
}
