import type { parseCommand } from "./command";
import type { ParseList } from "./list/types";
export type ParserContext = {
	readonly parseCommand: typeof parseCommand;
	readonly parseNestedList: ParseList;
};
