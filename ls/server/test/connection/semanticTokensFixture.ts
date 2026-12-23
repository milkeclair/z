import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { zSemanticTokens } from "../../src/connection/semanticTokens";
import { emptyShellEnvironment } from "../../src/diagnostics/emptyShellEnvironment";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { createTemporaryDirectories } from "../support/tempDirectories";

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
	temporaryDirectories.cleanup();
});

export function rawTokens(content: string) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-code-colors-"));
	temporaryDirectories.track(root);
	fs.writeFileSync(
		path.join(root, "definition.zsh"),
		"# $code [code | 'noop']: commands\nrun_code() { : }\n",
	);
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
		environment: emptyShellEnvironment(),
	});
	const programs = diagnostics.files.get(document.uri)?.codePrograms ?? [];

	return { document, result: zSemanticTokens({ document, programs }) };
}
