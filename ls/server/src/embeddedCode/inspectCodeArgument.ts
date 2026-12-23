import type { ResolutionContext } from "../diagnostics/calls";
import { uncertainWord } from "../diagnostics/uncertainWord";
import { appendItems } from "../util/appendItems";
import type { WordNode } from "../zshParser/ast";
import type { ArgumentProgress, SelectedParameter } from "./arguments";
import { decodeLiteral } from "./literal";
import { literalValue } from "./literalValue";

type ArgumentInspection = {
	readonly word: WordNode;
	readonly previous: ArgumentProgress;
	readonly selected: SelectedParameter;
	readonly context: ResolutionContext;
	readonly allowUnterminated: boolean;
};

export function inspectCodeArgument({
	word,
	previous,
	selected,
	context,
	allowUnterminated,
}: ArgumentInspection): ArgumentProgress {
	const current = {
		...previous,
		position: selected.position,
		uncertain: selected.uncertain,
	};
	const { parameter, prefix } = selected;

	if (
		parameter?.annotation.valueType !== "code" ||
		uncertainWord(word, context)
	) {
		return current;
	}

	if (word.raw.length > current.remaining) {
		return {
			...current,
			result: appendItems(current.result, { kind: "limit", word }),
		};
	}

	const bounded = {
		...current,
		remaining: current.remaining - word.raw.length,
	};
	const decoded = decodeLiteral(word, allowUnterminated);

	if (!decoded) {
		return bounded;
	}

	const source = literalValue(decoded, prefix);

	if (parameter.annotation.literalValues?.includes(source.text)) {
		return bounded;
	}

	return {
		...bounded,
		result: appendItems(bounded.result, {
			kind: "code",
			word,
			source,
			prefix: decoded.text.slice(0, prefix),
		}),
	};
}
