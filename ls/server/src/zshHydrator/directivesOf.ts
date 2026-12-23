import type { CommentNode } from "../zshParser/ast";
import type { ControlComment } from "./directive";
import { isHydratedComment } from "./isHydratedComment";

export function directivesOf(node: CommentNode): ControlComment["directives"] {
	return isHydratedComment(node) ? node.hydration.directives : [];
}
