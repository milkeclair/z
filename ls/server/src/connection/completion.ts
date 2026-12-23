import {
	type CompletionItem,
	CompletionItemKind,
	type CompletionParams,
	type Position,
} from "vscode-languageserver/node";
import { codeEdit } from "../embeddedCode/edit";
import { textPosition } from "../embeddedCode/textPosition";
import { literalWord } from "../refreshFunctions/word";
import { functionCommand } from "../resolution/functionCommand";
import { protocolRange } from "../resolution/protocolRange";
import { resolveFunction } from "../resolution/resolveFunction";
import type { SourceRange, Token } from "../zshParser/lexer";
import { callAt } from "./ast/callAt";
import { candidateNames } from "./ast/candidateNames";
import { type Cursor, cursorAt } from "./ast/cursor";
import { inside } from "./ast/inside";
import { commandInsertion } from "./ast/word";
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

			return [
				{
					label: name,
					kind: CompletionItemKind.Function,
					data: {
						file: target.info.file,
						line: target.info.line,
						args: target.info.args,
						uri: target.location.uri,
						name,
						offset: targetRange(target).start.offset,
						...(target.source || cursor.targets?.get(name)?.includes(target)
							? { local: true }
							: {}),
					},
					textEdit: { range: protocolRange(edit.range), newText: edit.newText },
				},
			];
		},
	);
}

const COMMAND_SEPARATORS = new Set([
	"semicolon",
	"andIf",
	"orIf",
	"pipe",
	"pipeErr",
	"background",
	"backgroundPipe",
	"backgroundBang",
	"leftBrace",
	"leftParen",
]);

const COMMAND_KEYWORDS = new Set([
	"if",
	"then",
	"elif",
	"else",
	"while",
	"until",
	"do",
	"time",
	"coproc",
]);

function isCommandSeparator(
	token: Pick<Token, "kind" | "metadata"> | null,
): boolean {
	return (
		token?.kind === "newline" ||
		(token?.kind === "operator" &&
			COMMAND_SEPARATORS.has(token.metadata.operatorKind ?? ""))
	);
}

function followsCommandKeyword(cursor: Pick<Cursor, "position">): boolean {
	const token = cursor.position.token;

	return (
		token?.kind === "word" &&
		cursor.position.offset >= token.range.end.offset &&
		!token.metadata.quoted &&
		COMMAND_KEYWORDS.has(token.value)
	);
}

function startsSubstitutionBody(cursor: Pick<Cursor, "position">): boolean {
	const substitution = cursor.position.path.findLast(
		(node) =>
			node.kind === "commandSubstitution" ||
			node.kind === "processSubstitution",
	);

	if (!substitution?.body) {
		return false;
	}

	return (
		cursor.position.offset >= substitution.body.range.start.offset &&
		cursor.position.offset <=
			(substitution.body.items[0]?.range.start.offset ??
				substitution.body.range.end.offset)
	);
}

function insideCompoundHeader(cursor: Pick<Cursor, "position">): boolean {
	return cursor.position.path.some((node) => {
		switch (node.kind) {
			case "forCommand":
			case "selectCommand":
			case "foreachCommand":
				return cursor.position.offset < node.body.range.start.offset;
			case "caseCommand":
				return !node.arms.some(
					(arm) =>
						arm.body.range.start.offset <= cursor.position.offset &&
						cursor.position.offset <= arm.body.range.end.offset,
				);
			default:
				return false;
		}
	});
}

function canStartCommand(cursor: Cursor): boolean {
	if (startsSubstitutionBody(cursor)) {
		return true;
	}

	const keyword = followsCommandKeyword(cursor);
	const token = cursor.position.token;

	if (token && token.kind !== "eof" && !isCommandSeparator(token) && !keyword) {
		return false;
	}

	const insideWord = cursor.position.path.some(
		(node) =>
			node.kind === "word" ||
			node.kind === "assign" ||
			node.kind === "redirect" ||
			node.kind === "precommandModifier" ||
			node.kind === "arithmeticExpansion",
	);

	return !insideWord && (keyword || !insideCompoundHeader(cursor));
}

function completionAtCursor(
	cursor: Cursor,
	requestPosition: Position,
): {
	readonly prefix: string;
	readonly range: SourceRange;
} | null {
	const call = callAt(cursor);
	const word = call?.invocation.commandName?.word;

	if (word && inside(word.range, cursor.position.offset)) {
		if (
			!functionCommand(call) ||
			word.range.start.line !== word.range.end.line
		) {
			return null;
		}

		const prefix = literalWord(
			word,
			cursor.position.offset - word.range.start.offset,
		);

		return prefix === null ? null : { prefix, range: word.range };
	}

	if (!canStartCommand(cursor)) {
		return null;
	}

	const position = cursor.program
		? textPosition(cursor.program.sourceText.lineStarts, cursor.position.offset)
		: { ...requestPosition, offset: cursor.position.offset };

	return { prefix: "", range: { start: position, end: position } };
}
