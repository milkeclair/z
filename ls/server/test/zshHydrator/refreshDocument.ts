import path from "node:path";
import { pathToFileURL } from "node:url";
import { TextDocument } from "vscode-languageserver-textdocument";

export function document({
	root,
	name,
	version,
	content,
}: {
	readonly root: string;
	readonly name: string;
	readonly version: number;
	readonly content: string;
}) {
	return TextDocument.create(
		pathToFileURL(path.join(root, name)).href,
		"shellscript",
		version,
		content,
	);
}
