import type { ArithmeticExpansionNode } from "../../../ast";
import { rangeFromTokens } from "../../rangeFromTokens";
import type { ParseState } from "../../state";
import { currentToken } from "../../state/cursor";
import { addDiagnostic } from "../../state/diagnostic";
import { tokenSlice } from "../../state/tokenSlice";
import { findLineBoundary } from "../opaque/findLineBoundary";
import { findOperatorEnd } from "../opaque/scan";
import { arithmeticSeparatorCount } from "./arithmeticSeparatorCount";
import { headerAt } from "./headerAt";
import type { LoopHeader } from "./iteration";

export function readArithmeticHeader(parserState: ParseState): LoopHeader {
	const start = parserState.index;
	const end = findOperatorEnd({
		tokens: parserState.input.tokens,
		index: parserState.index + 1,
		endOperatorKind: "arithmeticEnd",
	});
	const diagnosed =
		end === null
			? addDiagnostic({
					parserState,
					kind: "missingArithmeticEnd",
					message: "Missing arithmetic for closing delimiter",
					tokens: [currentToken(parserState)],
				})
			: parserState;
	const current = {
		...diagnosed,
		index:
			end === null
				? findLineBoundary(parserState.input.tokens, parserState.index + 1)
				: end + 1,
	};
	const tokens = tokenSlice({
		parserState: current,
		startIndex: start,
		endIndexExclusive: current.index,
	});

	const arithmetic: ArithmeticExpansionNode = {
		kind: "arithmeticExpansion",
		range: rangeFromTokens(tokens),
		raw: tokens.map((token) => token.value).join(""),
	};
	const invalid =
		end !== null && arithmeticSeparatorCount(arithmetic.raw.slice(2, -2)) !== 2;

	return {
		...headerAt(
			invalid
				? addDiagnostic({
						parserState: current,
						kind: "unexpectedToken",
						message: "Arithmetic for requires two clause separators",
						tokens,
					})
				: current,
		),
		arithmetic,
	};
}
