import type { AstNode } from "..";
import { type ChildCursor, syntaxChildCursor } from "./children";
import { concat } from "./concat";
import { fromArray } from "./fromArray";
import { many } from "./many";
import { one } from "./one";

function relatedOnly(node: AstNode): ChildCursor | null {
	switch (node.kind) {
		case "file":
			return fromArray(node.comments);
		case "functionDefinition":
			return one(node.header.leadingDoc);
		case "docBlock":
			return fromArray(node.comments);
		case "simpleCommand":
			if (node.semantic.role === "source") {
				return one(node.semantic.source.target);
			}

			if (node.semantic.role === "declaration") {
				return many(
					fromArray(node.semantic.declaration.options),
					fromArray(node.semantic.declaration.assignments),
					fromArray(node.semantic.declaration.names),
				);
			}

			return null;
		default:
			return null;
	}
}

export function relatedChildCursor(node: AstNode): ChildCursor | null {
	return concat(syntaxChildCursor(node), () => relatedOnly(node));
}
