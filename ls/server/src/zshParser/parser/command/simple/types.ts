import type { SimpleCommandNode } from "../../../ast";
import type { ParseState } from "../../state";

export type CommandSemanticInput = Pick<
	SimpleCommandNode,
	"prefix" | "invocation"
>;

export type SimpleCommandAccumulator = CommandSemanticInput & {
	readonly parserState: ParseState;
	readonly span: {
		readonly startIndex: number;
		readonly syntaxEndIndex: number;
	};
};
