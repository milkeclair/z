import type { Token } from "../zshParser/lexer";
import type { Cursor } from "./ast/cursor";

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

export function canStartCommand(cursor: Cursor): boolean {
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
