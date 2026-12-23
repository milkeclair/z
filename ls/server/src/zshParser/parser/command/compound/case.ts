import { again } from "../../../../util/again";
import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import { done } from "../../../../util/done";
import { loop } from "../../../../util/loop";
import type { CaseArmNode, WordNode } from "../../../ast";
import type { ParserContext } from "../../context";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { skipTrivia } from "../../state/trivia";
import { readWordNode } from "../../word/composite";
import { skipCommandTerm } from "../term";
import { endAt } from "./endAt";
import { isWordStart } from "./syntax";
import { takeKeyword } from "./takeKeyword";
import type { CompoundContents } from "./types";

function readSubject(parserState: ParseState): NodeResult<WordNode | null> {
	const current = skipTrivia(parserState);

	return isWordStart(current)
		? readWordNode(current)
		: {
				node: null,
				parserState: addDiagnostic({
					parserState: current,
					kind: "unexpectedToken",
					message: "Expected case subject",
					tokens: [currentToken(current)],
				}),
			};
}

function readPatterns(parserState: ParseState): {
	readonly patterns: readonly WordNode[];
	readonly parserState: ParseState;
} {
	const initial = { current: parserState, patterns: collectArray<WordNode>() };

	return loop<
		typeof initial,
		{
			readonly patterns: readonly WordNode[];
			readonly parserState: ParseState;
		}
	>(initial, (progress) => {
		const token = currentToken(progress.current);

		if (token.kind === "eof" || token.metadata.operatorKind === "rightParen") {
			return done({
				patterns: progress.patterns,
				parserState: progress.current,
			});
		}

		const word = isWordStart(progress.current)
			? readWordNode(progress.current)
			: null;

		return again({
			current: skipTrivia(word?.parserState ?? advanceState(progress.current)),
			patterns: word
				? appendItems(progress.patterns, word.node)
				: progress.patterns,
		});
	});
}

function readCaseArm(
	parserState: ParseState,
	context: ParserContext,
): NodeResult<CaseArmNode> {
	const open = currentToken(parserState);
	const patterns = readPatterns(
		open.metadata.operatorKind === "leftParen"
			? advanceState(parserState)
			: parserState,
	);
	const diagnosed =
		patterns.patterns.length === 0
			? addDiagnostic({
					parserState: patterns.parserState,
					kind: "unexpectedToken",
					message: "Expected case pattern",
					tokens: [currentToken(patterns.parserState)],
				})
			: patterns.parserState;
	const current =
		currentToken(diagnosed).metadata.operatorKind === "rightParen"
			? advanceState(diagnosed)
			: diagnosed;
	const body = context.parseNestedList(
		current,
		(token) =>
			endAt("esac")(token) ||
			token.metadata.operatorKind === "doubleSemicolon" ||
			token.metadata.operatorKind === "caseFallthrough" ||
			token.metadata.operatorKind === "caseContinue",
	);

	const close = currentToken(body.parserState);
	const termination =
		close.value === ";;" || close.value === ";&" || close.value === ";|"
			? close.value
			: null;

	return {
		node: {
			kind: "caseArm",
			range: {
				start: open.range.start,
				end: termination ? close.range.end : body.node.range.end,
			},
			patterns: patterns.patterns,
			body: body.node,
			ending: { terminator: termination ? close.range : null, termination },
		},
		parserState: body.parserState,
	};
}

export function readCaseBody(
	parserState: ParseState,
	context: ParserContext,
): NodeResult<CompoundContents> {
	const subject = readSubject(parserState);
	const afterIn = skipCommandTerm(
		takeKeyword(skipCommandTerm(subject.parserState), "in").parserState,
	);
	const initial = { current: afterIn, arms: collectArray<CaseArmNode>() };
	const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
		if (endAt("esac")(currentToken(progress.current))) {
			return done(progress);
		}

		const arm = readCaseArm(progress.current, context);
		const arms = appendItems(progress.arms, arm.node);

		return arm.node.ending.termination
			? again({ current: skipCommandTerm(advanceState(arm.parserState)), arms })
			: done({ current: arm.parserState, arms });
	});

	return {
		node: { kind: "caseCommand", subject: subject.node, arms: parsed.arms },
		parserState: parsed.current,
	};
}
