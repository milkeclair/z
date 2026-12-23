import { appendItems, collectArray } from "../../../../util/collections";
import { again, done, loop } from "../../../../util/loop";
import type { IfBranchNode } from "../../../ast";
import type { Token } from "../../../lexer";
import type { ParserContext } from "../../context";
import type { NodeResult, ParseState } from "../../state";
import { advanceState, currentToken } from "../../state";
import { endAt, isWord, takeKeyword } from "./syntax";
import type { CompoundContents } from "./types";

export function readIfBody({
	parserState,
	context,
	open,
}: {
	readonly parserState: ParseState;
	readonly context: ParserContext;
	readonly open: Token;
}): NodeResult<CompoundContents> {
	const initial = {
		current: parserState,
		keyword: open,
		branches: collectArray<IfBranchNode>(),
	};
	const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
		const condition = context.parseNestedList(
			progress.current,
			endAt("then", "fi"),
		);
		const then = takeKeyword(condition.parserState, "then");
		const body = context.parseNestedList(
			then.parserState,
			endAt("elif", "else", "fi"),
		);
		const branches = appendItems<IfBranchNode>(progress.branches, {
			kind: "ifBranch",
			range: { start: progress.keyword.range.start, end: body.node.range.end },
			keywords: {
				keyword: progress.keyword.range,
				thenKeyword: then.token?.range ?? null,
			},
			condition: condition.node,
			body: body.node,
		});
		const keyword = currentToken(body.parserState);

		return isWord(keyword, "elif")
			? again({ current: advanceState(body.parserState), keyword, branches })
			: done({
					current: body.parserState,
					keyword: progress.keyword,
					branches,
				});
	});
	const alternative = isWord(currentToken(parsed.current), "else")
		? context.parseNestedList(advanceState(parsed.current), endAt("fi"))
		: null;

	return {
		node: {
			kind: "ifCommand",
			branches: parsed.branches,
			elseBody: alternative?.node ?? null,
		},
		parserState: alternative?.parserState ?? parsed.current,
	};
}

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
