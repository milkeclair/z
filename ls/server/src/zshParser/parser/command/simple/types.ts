import type {
	AssignNode,
	CommandNameNode,
	PrecommandModifierNode,
	RedirectNode,
	WordNode,
} from "../../../ast";
import type { ParseState } from "../../state";

export type CommandSemanticInput = {
	readonly precommandModifiers: readonly PrecommandModifierNode[];
	readonly prefixAssignments: readonly AssignNode[];
	readonly commandName: CommandNameNode | null;
	readonly arguments: readonly WordNode[];
	readonly redirects: readonly RedirectNode[];
};

export type SimpleCommandAccumulator = CommandSemanticInput & {
	readonly parserState: ParseState;
	readonly startIndex: number;
	readonly syntaxEndIndex: number;
};
