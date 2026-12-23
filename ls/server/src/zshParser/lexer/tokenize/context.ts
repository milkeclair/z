import type { OperatorKind, Token } from "../token";
import type { HereDocRequest } from "./heredoc";
import { hereDocDelimiter } from "./heredoc";

type LexicalKind =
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

export function isDollarOpen(context: LexicalContext, offset: number): boolean {
	const previous = context.previous;

	return (
		previous?.kind === "word" &&
		previous.value.endsWith("$") &&
		previous.range.end.offset === offset
	);
}

export function isProcessOpen(
	context: LexicalContext,
	offset: number,
): boolean {
	const previous = context.previous;

	return Boolean(
		previous &&
			previous.range.end.offset === offset &&
			((previous.metadata.operatorKind === "redirect" &&
				(previous.value === "<" || previous.value === ">")) ||
				(previous.kind === "word" &&
					(previous.value === "=" || previous.value.endsWith("==")))),
	);
}

function enter({
	context,
	token,
	kind,
	close,
}: {
	readonly context: LexicalContext;
	readonly token: Token;
	readonly kind: LexicalKind;
	readonly close: OperatorKind;
}): LexicalContext {
	return {
		...createLexicalContext(),
		kind,
		close,
		previous: token,
		parent: { ...context, previous: token },
	};
}

function braceContextKind({
	context,
	dollar,
	adjacent,
}: {
	readonly context: LexicalContext;
	readonly dollar: boolean;
	readonly adjacent: boolean;
}): LexicalKind {
	if (dollar || context.kind === "parameter") {
		return "parameter";
	}

	return adjacent || context.kind === "word" ? "word" : "command";
}

function parenthesisContextKind({
	context,
	token,
	dollar,
	adjacent,
}: {
	readonly context: LexicalContext;
	readonly token: Token;
	readonly dollar: boolean;
	readonly adjacent: boolean;
}): LexicalKind {
	if (dollar || isProcessOpen(context, token.range.start.offset)) {
		return "command";
	}

	if (context.kind === "arithmetic" || context.kind === "math") {
		return "math";
	}

	if (adjacent && context.previous?.value.endsWith("=")) {
		return "array";
	}

	if (
		adjacent ||
		context.kind === "word" ||
		context.kind === "array" ||
		context.kind === "parameter" ||
		context.kind === "condition"
	) {
		return "word";
	}

	return "command";
}

export function advanceLexicalContext(
	context: LexicalContext,
	token: Token,
): LexicalContext {
	if (context.close === token.metadata.operatorKind && context.parent) {
		return { ...context.parent, previous: token };
	}

	const dollar = isDollarOpen(context, token.range.start.offset);
	const adjacent =
		context.previous?.kind === "word" &&
		context.previous.range.end.offset === token.range.start.offset;

	if (token.metadata.operatorKind === "arithmeticStart") {
		return enter({
			context,
			token,
			kind: "arithmetic",
			close: "arithmeticEnd",
		});
	}

	if (
		token.metadata.operatorKind === "conditionStart" &&
		context.kind === "command"
	) {
		return enter({ context, token, kind: "condition", close: "conditionEnd" });
	}

	if (token.metadata.operatorKind === "leftBrace") {
		return enter({
			context,
			token,
			kind: braceContextKind({ context, dollar, adjacent }),
			close: "rightBrace",
		});
	}

	if (token.metadata.operatorKind === "leftParen") {
		return enter({
			context,
			token,
			kind: parenthesisContextKind({ context, token, dollar, adjacent }),
			close: "rightParen",
		});
	}

	const base = {
		...context,
		previous: token,
		heredocs: { ...context.heredocs, readHereDocs: false },
	};

	if (context.kind !== "command") {
		return base;
	}

	if (
		token.metadata.operatorKind === "redirect" &&
		(token.value === "<<" || token.value === "<<-")
	) {
		return {
			...base,
			heredocs: {
				...base.heredocs,
				awaitingHereDoc: {
					operatorOffset: token.range.start.offset,
					stripTabs: token.value === "<<-",
				},
			},
		};
	}

	const awaiting = context.heredocs.awaitingHereDoc;

	if (awaiting && token.kind === "word") {
		return {
			...base,
			heredocs: {
				...base.heredocs,
				pendingHereDocs: [
					...context.heredocs.pendingHereDocs,
					{ ...awaiting, ...hereDocDelimiter(token.value, awaiting.stripTabs) },
				],
				awaitingHereDoc: null,
			},
		};
	}

	if (token.kind === "newline") {
		return {
			...base,
			heredocs: {
				...base.heredocs,
				readHereDocs: context.heredocs.pendingHereDocs.length > 0,
				awaitingHereDoc: null,
			},
		};
	}

	return base;
}
