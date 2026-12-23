import type { DocBlockNode } from "../zshParser/ast";
import type { HydratedDocBlock } from "./hydrate";

export function isHydratedDocBlock(
	node: DocBlockNode,
): node is HydratedDocBlock {
	return (
		"hydration" in node &&
		typeof node.hydration === "object" &&
		node.hydration !== null &&
		"kind" in node.hydration &&
		node.hydration.kind === "functionDocumentation"
	);
}
