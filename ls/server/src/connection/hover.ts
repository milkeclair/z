import { type HoverParams, MarkupKind } from "vscode-languageserver/node";
import { zArgumentHover } from "./argumentHover";
import { cursorAt } from "./ast/cursor";
import { targetAtName } from "./ast/targetAtName";
import { commentMarkdown } from "./hook";
import type { HoverContent, LanguageFeatureRequest } from "./type";

export function zHover({
	params,
	documents,
	snapshot,
	programs,
}: LanguageFeatureRequest<HoverParams>): HoverContent | null {
	const document = documents.get(params.textDocument.uri);

	if (!document) {
		return null;
	}

	const cursor = cursorAt({
		snapshot,
		document,
		inputOffset: document.offsetAt(params.position),
		programs,
	});

	if (!cursor) {
		return null;
	}

	const match = targetAtName(snapshot, cursor);

	if (match) {
		return {
			contents: {
				kind: MarkupKind.Markdown,
				value: commentMarkdown({
					comment: match.target.info.documentation,
					funcName: match.target.name,
					args: match.target.info.args,
				}),
			},
		};
	}

	return zArgumentHover(snapshot, cursor);
}
