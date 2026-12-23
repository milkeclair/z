import { addValue } from "../util/addValue";
import type { Usage } from "./facts";

export function use(usage: Usage, name: string): Usage {
	if (name === "@" || name === "*") {
		return { ...usage, references: { ...usage.references, all: true } };
	}

	return [...name].every((char) => char >= "0" && char <= "9")
		? {
				...usage,
				references: {
					...usage.references,
					positions: addValue(usage.references.positions, Number(name)),
				},
			}
		: {
				...usage,
				references: {
					...usage.references,
					names: addValue(usage.references.names, name),
				},
			};
}
