import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { createTemporaryDirectories } from "../support/tempDirectories";
import { definitions } from "./definitions";
import { environment } from "./environment";

const temporaryDirectories = createTemporaryDirectories();

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});

export function createDiagnosticProject(
	content: string,
	documentation = definitions,
) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-code-diagnostic-"));
	temporaryDirectories.track(root);
	const definitionFile = path.join(root, "definition.zsh");
	fs.writeFileSync(definitionFile, documentation);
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
	const diagnostics = refreshDiagnosticSnapshot({ snapshot, environment });

	return {
		root,
		definitionFile,
		textDocument: document,
		snapshot,
		diagnostics,
	};
}
