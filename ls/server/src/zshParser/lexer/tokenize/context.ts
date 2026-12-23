import type { OperatorKind, Token } from "../token";
import type { HereDocRequest } from "./heredoc";

export type LexicalKind =
	| "command"
	| "array"
	| "word"
	| "parameter"
	| "arithmetic"
	| "math"
	| "condition";

export type LexicalContext = {
	readonly kind: LexicalKind;
	readonly close: OperatorKind | null;
	readonly previous: Token | null;
	readonly heredocs: {
		readonly pendingHereDocs: readonly HereDocRequest[];
		readonly awaitingHereDoc: Pick<
			HereDocRequest,
			"operatorOffset" | "stripTabs"
		> | null;
		readonly readHereDocs: boolean;
	};
	readonly parent: LexicalContext | null;
};

export function createLexicalContext(): LexicalContext {
	return {
		kind: "command",
		close: null,
		previous: null,
		heredocs: {
			pendingHereDocs: [],
			awaitingHereDoc: null,
			readHereDocs: false,
		},
		parent: null,
	};
}
