import type { CommentNode } from "../zshParser/ast";
import type { HydratedComment } from "./hydrate";

export function isHydratedComment(node: CommentNode): node is HydratedComment {
	return (
		"hydration" in node &&
		typeof node.hydration === "object" &&
		node.hydration !== null &&
		"kind" in node.hydration &&
		node.hydration.kind === "controlComment"
	);
}
