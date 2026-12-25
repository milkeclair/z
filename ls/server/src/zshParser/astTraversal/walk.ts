import type { AstNode } from '../ast';
import { foldAst, type WalkControl, type WalkOptions } from './fold';

export function walk(
  root: AstNode,
  visit: (node: AstNode, depth: number) => WalkControl,
  options: WalkOptions = {},
): void {
  foldAst(
    root,
    undefined,
    (_previous, node, depth) => ({ state: undefined, control: visit(node, depth) }),
    options,
  );
}
