import type { AstNode } from "..";
import { foldAst, type WalkControl, type WalkOptions } from "./foldAst";

export function walk({
	root,
	visit,
	options = {},
}: {
	readonly root: AstNode;
	readonly visit: (node: AstNode, depth: number) => WalkControl;
	readonly options?: WalkOptions;
}): void {
	foldAst({
		root,
		initial: undefined,
		reduce: ({ previous: _previous, node, depth }) => ({
			traversal: undefined,
			control: visit(node, depth),
		}),
		options,
	});
}
