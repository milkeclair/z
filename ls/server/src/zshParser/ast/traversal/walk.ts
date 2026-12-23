import { produce } from "../../../util/collections";
import { again, done, loop } from "../../../util/loop";
import { pushStack, type Stack, stackValues } from "../../../util/stack";
import type { AstNode } from "..";
import {
	type ChildCursor,
	relatedChildCursor,
	syntaxChildCursor,
} from "./children";

export type WalkControl = void | "skip" | "stop";

export type WalkOptions = {
	readonly includeRelated?: boolean;
};

export type TraversalFrame = {
	readonly node: AstNode;
	readonly children: ChildCursor | null;
	readonly depth: number;
};

type Task =
	| {
			readonly kind: "node";
			readonly node: AstNode;
			readonly depth: number;
	  }
	| {
			readonly kind: "children";
			readonly cursor: ChildCursor | null;
			readonly depth: number;
	  };

export type FoldStep<State> = {
	readonly traversal: State;
	readonly control?: WalkControl;
};

type FoldProgress<State> = {
	readonly result: State;
	readonly tasks: Stack<Task> | null;
};

export function foldAst<State>(
	root: AstNode,
	initial: State,
	reduce: (traversal: State, node: AstNode, depth: number) => FoldStep<State>,
	options: WalkOptions = {},
): State {
	if (!options.includeRelated) {
		return foldNodes({ root, initial, reduce, childCursor: syntaxChildCursor });
	}

	// ASTをキーとして保持し、重複の判定でノード自体をdraftへ変換しない。
	const result = produce(
		{ seen: new Map<AstNode, true>(), read: () => initial },
		(draft) => {
			const value = foldNodes({
				root,
				initial,
				reduce,
				childCursor: relatedChildCursor,
				seen: draft.seen,
			});
			draft.read = () => value;
		},
	);

	return result.read();
}

function foldNodes<State>({
	root,
	initial,
	reduce,
	childCursor,
	seen,
}: {
	readonly root: AstNode;
	readonly initial: State;
	readonly reduce: (
		traversal: State,
		node: AstNode,
		depth: number,
	) => FoldStep<State>;
	readonly childCursor: (node: AstNode) => ChildCursor | null;
	readonly seen?: Map<AstNode, true>;
}): State {
	const progress: FoldProgress<State> = {
		result: initial,
		tasks: pushStack({ kind: "node", node: root, depth: 0 }),
	};

	return loop<FoldProgress<State>, State>(progress, (traversal) => {
		const stack = traversal.tasks;

		if (!stack) {
			return done(traversal.result);
		}

		const task = stack.value;
		const remaining = stack.next;

		if (task.kind === "children") {
			const cursor = task.cursor;

			return cursor
				? again({
						...traversal,
						tasks: pushStack<Task>(
							{ kind: "node", node: cursor.node, depth: task.depth },
							pushStack<Task>(
								{ kind: "children", cursor: cursor.tail(), depth: task.depth },
								remaining,
							),
						),
					})
				: again({ ...traversal, tasks: remaining });
		}

		if (seen?.has(task.node)) {
			return again({ ...traversal, tasks: remaining });
		}

		const result = reduce(traversal.result, task.node, task.depth);

		if (result.control === "stop") {
			return done(result.traversal);
		}

		seen?.set(task.node, true);

		return again({
			result: result.traversal,
			tasks:
				result.control === "skip"
					? remaining
					: pushStack<Task>(
							{
								kind: "children",
								cursor: childCursor(task.node),
								depth: task.depth + 1,
							},
							remaining,
						),
		});
	});
}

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

function hasKind<K extends AstNode["kind"]>(
	node: AstNode,
	kind: K,
): node is Extract<
	AstNode,
	{
		readonly kind: K;
	}
> {
	return node.kind === kind;
}

export function findAll<K extends AstNode["kind"]>(
	root: AstNode,
	kind: K,
	options: WalkOptions = {},
): readonly Extract<
	AstNode,
	{
		readonly kind: K;
	}
>[] {
	type Node = Extract<AstNode, { readonly kind: K }>;

	const nodes = foldAst<Stack<Node> | null>(
		root,
		null,
		(previous, node) => ({
			traversal: hasKind(node, kind) ? pushStack(node, previous) : previous,
		}),
		options,
	);

	return Array.from(stackValues(nodes)).toReversed();
}
