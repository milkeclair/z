import { appendItems } from "../../../../util/appendItems";
import { collectArray } from "../../../../util/collectArray";
import type { WordNode, WordPartNode } from "../../../ast";
import type { ParserDiagnostic } from "../../diagnostic";
import type { NodeResult, ParseState } from "../../state";
import { advanceState } from "../../state/advanceState";
import { createWordNode } from "..";
import { createCompositeWord } from "./node";
import { readSubstitutionBody } from "./readSubstitutionBody";
import { readWordTokens } from "./token";

export function readWordNode(parserState: ParseState): NodeResult<WordNode> {
	const result = readWordTokens({
		tokens: parserState.input.tokens,
		index: parserState.index,
		collected: [],
	});
	const syntax =
		result.tokens.length === 1
			? createWordNode(result.tokens[0])
			: createCompositeWord(result.tokens);
	const parsed = syntax.parts.reduce(
		(previous, part) => {
			if (
				part.kind !== "commandSubstitution" &&
				part.kind !== "processSubstitution"
			) {
				return {
					comments: previous.comments,
					diagnostics: previous.diagnostics,
					parts: appendItems(previous.parts, part),
				};
			}

			const body = readSubstitutionBody({
				raw: part.raw,
				range: part.range,
				parserState,
				comments: previous.comments,
			});

			return {
				parts: appendItems(previous.parts, { ...part, body: body.body }),
				comments: body.comments,
				diagnostics: previous.diagnostics.concat(body.diagnostics),
			};
		},
		{
			parts: collectArray<WordPartNode>(),
			comments: parserState.comments,
			diagnostics: collectArray<ParserDiagnostic>(),
		},
	);
	const next = advanceState(parserState, result.nextIndex - parserState.index);

	return {
		node: { ...syntax, parts: parsed.parts },
		parserState: {
			...next,
			comments: parsed.comments,
			control: {
				...next.control,
				stopped:
					next.control.stopped ||
					parsed.diagnostics.some(
						(item) => item.kind === "nestingLimitExceeded",
					),
			},
			diagnostics: [...next.diagnostics, ...parsed.diagnostics],
		},
	};
}
