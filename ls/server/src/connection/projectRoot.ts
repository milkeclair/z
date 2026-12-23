import path from "path";
import { fileURLToPath } from "url";
import type { InitializeParams } from "vscode-languageserver/node";

// 古いクライアントは workspaceFolders を送らず、旧形式のルートだけを渡す。
type WorkspaceRoots = Pick<InitializeParams, "workspaceFolders"> & {
	readonly rootUri?: string | null;
	readonly rootPath?: string | null;
};

export function workspaceProjectRoot(params: WorkspaceRoots): string {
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
