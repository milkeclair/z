import {
	type CompletionItem,
	CompletionItemKind,
	type CompletionParams,
} from "vscode-languageserver/node";
import { codeEdit } from "../embeddedCode/edit";
import { protocolRange } from "../resolution/protocolRange";
import { resolveFunction } from "../resolution/resolveFunction";
import { candidateNames } from "./ast/candidateNames";
import { cursorAt } from "./ast/cursor";
import { commandInsertion } from "./ast/word";
import { completionAtCursor } from "./completionAtCursor";
import { targetRange } from "./targetRange";
import type { LanguageFeatureRequest } from "./type";

export function zCompletion({
	params,
	documents,
	snapshot,
	showPrivateFunctions,
	programs,
}: LanguageFeatureRequest<CompletionParams> & {
	readonly showPrivateFunctions: boolean;
}): CompletionItem[] | null {
	const document = documents.get(params.textDocument.uri);

	if (!document) {
		return null;
	}

	const requestOffset = document.offsetAt(params.position);
	const cursor = cursorAt({
		snapshot,
		document,
		inputOffset: requestOffset,
		programs,
	});

	if (!cursor) {
		return [];
	}

	const completion = completionAtCursor(cursor, params.position);

	if (!completion) {
		return [];
	}

	const { prefix, range } = completion;

	return [...candidateNames(snapshot, cursor)].flatMap(
		(name): CompletionItem[] => {
			if (
				!name.startsWith(prefix) ||
				(!showPrivateFunctions &&
					name.split(".").some((segment) => segment.startsWith("_")))
			) {
				return [];
			}

			const target = resolveFunction({ snapshot, name, cursor });

			if (!target) {
				return [];
			}

			return completionItem({ cursor, range, name, requestOffset, target });
		},
	);
}

type CompletionInput = {
	readonly cursor: import("./ast/cursor").Cursor;
	readonly range: import("../zshParser/lexer").SourceRange;
	readonly name: string;
	readonly requestOffset: number;
	readonly target: import("../refreshFunctions/target").FunctionTarget;
};
function completionItem({
	cursor,
	range,
	name,
	requestOffset,
	target,
}: CompletionInput): CompletionItem[] {
	const edit = cursor.program
		? codeEdit({
				program: cursor.program,
				range,
				newText: commandInsertion(name),
			})
		: { range, newText: commandInsertion(name) };

	if (
		edit.range.start.line !== edit.range.end.line ||
		edit.range.start.offset > requestOffset ||
		edit.range.end.offset < requestOffset
	) {
		return [];
	}

	const item: CompletionItem = {
		label: name,
		kind: CompletionItemKind.Function,
		textEdit: { range: protocolRange(edit.range), newText: edit.newText },
	};
	item.data = {
		file: target.info.file,
		line: target.info.line,
		args: target.info.args,
		uri: target.location.uri,
		name,
		offset: targetRange(target).start.offset,
		...(target.source || cursor.targets?.get(name)?.includes(target)
			? { local: true }
			: {}),
	};

	return [item];
}
