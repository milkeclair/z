import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import type { PipelineModifierNode } from "../../ast";
import type { Token } from "../../lexer";
import type { ParseState } from "../state";
import { advanceState } from "../state/advanceState";
import { currentToken } from "../state/cursor";
import { addDiagnostic } from "../state/diagnostic";
import { skipTrivia } from "../state/trivia";

type PipelineModifierResult = {
	readonly modifier: PipelineModifierNode | null;
	readonly parserState: ParseState;
};

export function readPipelineModifier(
	parserState: ParseState,
): PipelineModifierResult {
	const current = skipTrivia(parserState);
	const token = currentToken(current);
	const type = pipelineModifierType(token);

	if (!type) {
		return {
			modifier: null,
			parserState: current,
		};
	} else {
		return {
			modifier: {
				kind: "pipelineModifier",
				range: token.range,
				type,
			},
			parserState: skipPipelineModifiers(advanceState(current)),
		};
	}
}

function skipPipelineModifiers(parserState: ParseState): ParseState {
	return loop(skipTrivia(parserState), (current) => {
		const token = currentToken(current);

		return pipelineModifierType(token)
			? again(
					skipTrivia(
						advanceState(
							addDiagnostic({
								parserState: current,
								kind: "unexpectedToken",
								message:
									"Multiple pipeline modifiers are not allowed: " + token.value,
								tokens: [token],
							}),
						),
					),
				)
			: done(current);
	});
}

function pipelineModifierType(
	token: Pick<Token, "kind" | "value">,
): PipelineModifierNode["type"] | null {
	if (token.kind !== "word") {
		return null;
	} else if (token.value === "!") {
		return "bang";
	} else if (token.value === "coproc") {
		return "coproc";
	} else {
		return null;
	}
}
