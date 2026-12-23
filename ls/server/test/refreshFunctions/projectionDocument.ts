import path from "node:path";
import { pathToFileURL } from "node:url";
import { TextDocument } from "vscode-languageserver-textdocument";

export function document({
	root,
	file,
	version,
	content,
}: {
	readonly root: string;
	readonly file: string;
	readonly version: number;
	readonly content: string;
}) {
	return TextDocument.create(
		pathToFileURL(path.join(root, file)).href,
		"shellscript",
		version,
		content,
	);
}
