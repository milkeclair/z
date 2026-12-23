import type { FunctionSnapshot } from "../../refreshFunctions/main";
import type { FunctionTarget } from "../../refreshFunctions/target";
import { literalWord } from "../../refreshFunctions/word";
import type { WordNode } from "../../zshParser/ast";
import { callAt } from "./callAt";
import { calledFunction } from "./calledFunction";
import type { Cursor } from "./cursor";
import { inside } from "./inside";

function declarationAt(
	snapshot: Pick<FunctionSnapshot, "targets">,
	cursor: Cursor,
): FunctionTarget | null {
	for (const node of cursor.position.path.toReversed()) {
		if (node.kind !== "functionDefinition") {
			continue;
		}

		const word = node.header.names.find((name) =>
			inside(name.range, cursor.position.offset),
		);

		if (!word) {
			return null;
		}

		const name = literalWord(word);

		return name
			? ((cursor.program?.scope.targets ?? cursor.targets ?? snapshot.targets)
					.get(name)
					?.find((target) => target.location.nameNode === word) ?? null)
			: null;
	}

	return null;
}

export function targetAtName(
	snapshot: FunctionSnapshot,
	cursor: Cursor,
): {
	readonly target: FunctionTarget;
	readonly word: WordNode;
} | null {
	const declared = declarationAt(snapshot, cursor);

	if (declared) {
		return { target: declared, word: declared.location.nameNode };
	}

	const command = callAt(cursor);
	const word = command?.invocation.commandName?.word;

	if (!word || !inside(word.range, cursor.position.offset)) {
		return null;
	}

	const target = calledFunction(snapshot, cursor);

	return target ? { target, word } : null;
}
