import type { DocBlockNode, FunctionDefinitionNode } from "../zshParser/ast";
import type { FunctionDocumentation } from "./documentation";
import { hasDocumentation } from "./hasDocumentation";

export function documentationOf(
	node: FunctionDefinitionNode | DocBlockNode,
): FunctionDocumentation | null {
	const block =
		node.kind === "functionDefinition" ? node.header.leadingDoc : node;

	return block && hasDocumentation(block) ? block.hydration : null;
}
