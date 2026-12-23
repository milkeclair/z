import type { AstNode } from "..";
import { foldAst, type WalkControl, type WalkOptions } from "./foldAst";

export function walk(
	root: AstNode,
	visit: (node: AstNode, depth: number) => WalkControl,
	options: WalkOptions = {},
): void {
	foldAst(
		root,
		undefined,
		(_previous, node, depth) => ({
			traversal: undefined,
			control: visit(node, depth),
		}),
		options,
	);
}
