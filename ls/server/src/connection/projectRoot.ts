import path from "path";
import { fileURLToPath } from "url";
import type { InitializeParams } from "vscode-languageserver/node";

export function workspaceProjectRoot(params: InitializeParams): string {
	for (const folder of params.workspaceFolders ?? []) {
		const root = localRoot(folder.uri);

		if (root) {
			return root;
		}
	}

	return (
		localRoot(params.rootUri) ||
		(params.rootPath ? path.resolve(params.rootPath) : "")
	);
}

function localRoot(uri: string | null | undefined): string {
	if (!uri) {
		return "";
	}

	try {
		return path.resolve(fileURLToPath(uri));
	} catch {
		return "";
	}
}
