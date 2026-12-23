import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { createTemporaryDirectories } from "../support/tempDirectories";
import { definition } from "./definition";

const temporaryDirectories = createTemporaryDirectories();

export function createTestProject(source: string, definitions = definition) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-provider-"));
	temporaryDirectories.track(root);
	const definitionUri = pathToFileURL(path.join(root, "日本語 name.zsh")).href;
	fs.writeFileSync(path.join(root, "日本語 name.zsh"), definitions);
	const offset = source.indexOf("¦");

	if (offset < 0) {
		throw new Error("cursor required");
	}

	const document = TextDocument.create(
		pathToFileURL(path.join(root, "caller.zsh")).href,
		"shellscript",
		1,
		source.replace("¦", ""),
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [document],
	});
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
		request: { snapshot, params, documents, showPrivateFunctions: true },
	};
}

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});
