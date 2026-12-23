import path from "path";
import type { TextDocument } from "vscode-languageserver-textdocument";

export type DocumentInput = {
	readonly relativePath: string;
	readonly absolutePath: string;
	readonly document: TextDocument;
};

export function relativeProjectPath(
	projectRoot: string,
	filename: string,
): string | null {
	const relative = path.relative(
		projectRoot,
		path.resolve(projectRoot, filename),
	);

	return relative &&
		relative !== ".." &&
		!relative.startsWith(".." + path.sep) &&
		!path.isAbsolute(relative) &&
		relative.endsWith(".zsh")
		? relative
		: null;
}
