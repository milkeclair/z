import type { TextDocument } from "vscode-languageserver-textdocument";
import type { DiagnosticSnapshot } from "./snapshot";
import type { Diagnostics } from "./type";

export function validateTextDocument({
	diagnostics,
	textDocument,
}: {
	readonly diagnostics: Pick<DiagnosticSnapshot, "files">;
	readonly textDocument: TextDocument;
}): Diagnostics[] {
	const file = diagnostics.files.get(textDocument.uri);

	return file?.input.version === textDocument.version ? [...file.items] : [];
}
