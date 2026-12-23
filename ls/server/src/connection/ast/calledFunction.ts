import type { FunctionSnapshot } from "../../refreshFunctions/main";
import type { FunctionTarget } from "../../refreshFunctions/target";
import { literalWord } from "../../refreshFunctions/word";
import { functionCommand } from "../../resolution/functionCommand";
import { resolveFunction } from "../../resolution/resolveFunction";
import { callAt } from "./callAt";
import type { Cursor } from "./cursor";

export function calledFunction(
	snapshot: FunctionSnapshot,
	cursor: Cursor,
): FunctionTarget | null {
	const command = callAt(cursor);

	if (!command?.invocation.commandName || !functionCommand(command)) {
		return null;
	}

	const name = literalWord(command.invocation.commandName.word);

	return name ? resolveFunction({ snapshot, name, cursor }) : null;
}
