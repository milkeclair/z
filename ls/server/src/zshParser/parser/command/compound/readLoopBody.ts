import type { ParserContext } from "../../context";
import type { NodeResult, ParseState } from "../../state";
import { endAt } from "./endAt";
import { takeKeyword } from "./takeKeyword";
import type { CompoundContents } from "./types";

export function readLoopBody({
	parserState,
	context,
	kind,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly kind: "whileCommand" | "untilCommand";
}): NodeResult<CompoundContents> {
	const condition = context.parseNestedList(parserState, endAt("do", "done"));
	const keyword = takeKeyword(condition.parserState, "do");
	const body = context.parseNestedList(keyword.parserState, endAt("done"));

	return {
		node: { kind, condition: condition.node, body: body.node },
		parserState: body.parserState,
	};
}
