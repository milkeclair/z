import { literalWord } from "../refreshFunctions/word";
import type { WordNode } from "../zshParser/ast";
import type { ResolutionContext } from "./commandResolution";
import { simpleParameter } from "./simpleParameter";

export function uncertainWord(
	word: WordNode,
	context: Pick<ResolutionContext, "environment" | "aliasesByKind">,
): boolean {
	const environment = context.environment;
	const literal = literalWord(word);

	if (literal !== null) {
		if (
			!word.quoting.quoted &&
			(context.aliasesByKind.globalAliases.has(literal) ||
				(environment.kind === "available" &&
					environment.symbols.globalAliases.has(literal)))
		) {
			return true;
		}

		return (
			!word.quoting.quoted &&
			[...word.raw].some((char) => "*?[{~(".includes(char))
		);
	}

	if (word.quoting.quoteKind !== "double") {
		return true;
	}

	return word.parts.some(
		(part) =>
			part.kind === "parameterExpansion" &&
			(simpleParameter(part.raw) === null || simpleParameter(part.raw) === "@"),
	);
}
