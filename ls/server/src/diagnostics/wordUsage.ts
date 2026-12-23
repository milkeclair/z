import type { WordNode } from "../zshParser/ast";
import type { Usage } from "./facts";
import { identifier } from "./identifier";
import { simpleParameter } from "./simpleParameter";
import { use } from "./use";

export function wordUsage(word: WordNode, usage: Usage): Usage {
	return word.parts.reduce((previous, part) => {
		if (part.kind === "variableReference") {
			const current = use(previous, part.name.value);
			const rest = word.raw.slice(
				part.range.end.offset - word.range.start.offset,
			);
			const close = rest.indexOf("]");

			return rest.startsWith("[") &&
				close > 1 &&
				identifier(rest.slice(1, close))
				? use(current, rest.slice(1, close))
				: current;
		}

		if (part.kind === "parameterExpansion") {
			const name = simpleParameter(part.raw);

			return name === null ? uncertainUsage(previous) : use(previous, name);
		}

		return part.kind === "arithmeticExpansion"
			? uncertainUsage(previous)
			: previous;
	}, usage);
}

function uncertainUsage(usage: Usage): Usage {
	return { ...usage, uncertain: true };
}
