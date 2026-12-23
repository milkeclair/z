import type { SimpleCommandSemantic } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildSemantic(
	semantic: SimpleCommandSemantic,
	mapped: NodeMap,
): SimpleCommandSemantic {
	if (semantic.role === "source") {
		return {
			...semantic,
			source: {
				...semantic.source,
				target: semantic.source.target
					? getMappedNode({
							mapped,
							node: semantic.source.target,
							kind: "word",
						})
					: null,
			},
		};
	}

	if (semantic.role === "declaration") {
		return {
			...semantic,
			declaration: {
				...semantic.declaration,
				options: semantic.declaration.options.map((option) =>
					getMappedNode({ mapped, node: option, kind: "option" }),
				),
				assignments: semantic.declaration.assignments.map((assignment) =>
					getMappedNode({ mapped, node: assignment, kind: "assign" }),
				),
				names: semantic.declaration.names.map((variable) =>
					getMappedNode({ mapped, node: variable, kind: "variableName" }),
				),
			},
		};
	}

	return semantic;
}
