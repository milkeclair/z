import type { AstNode, PipelineNode } from "..";
import { getMappedNode } from "./getMappedNode";
import type { NodeMap } from "./map";

export function rebuildPipeline(node: PipelineNode, mapped: NodeMap): AstNode {
	return {
		...node,
		prefix: {
			timing: node.prefix.timing
				? getMappedNode({
						mapped,
						node: node.prefix.timing,
						kind: "pipelineTiming",
					})
				: null,
			modifier: node.prefix.modifier
				? getMappedNode({
						mapped,
						node: node.prefix.modifier,
						kind: "pipelineModifier",
					})
				: null,
		},
		first: getMappedNode({ mapped, node: node.first, kind: node.first.kind }),
		rest: node.rest.map((continuation) => ({
			operator: getMappedNode({
				mapped,
				node: continuation.operator,
				kind: "pipelineOperator",
			}),
			command: getMappedNode({
				mapped,
				node: continuation.command,
				kind: continuation.command.kind,
			}),
		})),
	};
}
