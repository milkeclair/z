import { fileURLToPath } from "url";
import type { TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { type DocumentInput, relativeProjectPath } from "./inputs";

function documentList(
	documents: readonly TextDocument[] | TextDocuments<TextDocument>,
): readonly TextDocument[] {
	if ("all" in documents) {
		return documents.all();
	} else {
		return documents;
	}
}

export function openProjectDocuments(
	projectRoot: string,
	documents: readonly TextDocument[] | TextDocuments<TextDocument>,
): readonly DocumentInput[] {
	return documentList(documents).flatMap((document) => {
		const absolutePath = pathFromUri(document.uri);
		const relativePath = absolutePath
			? relativeProjectPath(projectRoot, absolutePath)
			: null;

		if (!absolutePath || !relativePath) {
			return [];
		} else {
			return [
				{
					relativePath,
					absolutePath,
					document,
				},
			];
		}
	});
}

function pathFromUri(uri: string): string | null {
	try {
		return fileURLToPath(uri);
	} catch {
		return null;
	}
}
