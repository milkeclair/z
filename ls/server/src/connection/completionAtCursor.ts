import type { Position } from "vscode-languageserver/node";
import { textPosition } from "../embeddedCode/textPosition";
import { literalWord } from "../refreshFunctions/word";
import { functionCommand } from "../resolution/functionCommand";
import type { SourceRange } from "../zshParser/lexer";
import { callAt } from "./ast/callAt";
import type { Cursor } from "./ast/cursor";
import { inside } from "./ast/inside";
import { canStartCommand } from "./canStartCommand";

export function completionAtCursor(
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
