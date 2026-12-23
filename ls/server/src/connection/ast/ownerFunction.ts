import type { FunctionSnapshot } from "../../refreshFunctions/main";
import type { FunctionTarget } from "../../refreshFunctions/target";
import { literalWord } from "../../refreshFunctions/word";
import type { FunctionDefinitionNode } from "../../zshParser/ast";
import type { Cursor } from "./cursor";

export function ownerFunction(
	snapshot: Pick<FunctionSnapshot, "targets">,
	cursor: Cursor,
): FunctionTarget | null {
	const definition = cursor.position.path
		.toReversed()
		.find(
			(node): node is FunctionDefinitionNode =>
				node.kind === "functionDefinition",
		);

	if (!definition) {
		return null;
	}

	for (const word of definition.header.names) {
		const name = literalWord(word);
		const target = name
			? (cursor.program?.scope.targets ?? cursor.targets ?? snapshot.targets)
					.get(name)
					?.find((candidate) => candidate.definition === definition)
			: null;

		if (target) {
			return target;
		}
	}

	return null;
}
