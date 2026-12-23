import { MarkupKind } from "vscode-languageserver/node";

export function markdownDocumentation(value: string): {
	readonly kind: "markdown";
	readonly value: string;
} {
	return {
		kind: MarkupKind.Markdown,
		value,
	};
}
