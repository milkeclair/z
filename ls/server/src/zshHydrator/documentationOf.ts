import type { DocBlockNode, FunctionDefinitionNode } from "../zshParser/ast";
import type { FunctionDocumentation } from "./documentation";
import { isHydratedDocBlock } from "./isHydratedDocBlock";

export function documentationOf(
	node: FunctionDefinitionNode | DocBlockNode,
): FunctionDocumentation | null {
	const block =
		node.kind === "functionDefinition" ? node.header.leadingDoc : node;

	return block && isHydratedDocBlock(block) ? block.hydration : null;
}
