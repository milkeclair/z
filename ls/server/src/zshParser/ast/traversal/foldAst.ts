import { again } from "../../../util/again";
import { produce } from "../../../util/collections";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { pushStack, type Stack } from "../../../util/stack";
import type { AstNode } from "..";
import { type ChildCursor, syntaxChildCursor } from "./children";
import { relatedChildCursor } from "./relatedChildCursor";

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

type FoldStep<State> = {
	readonly traversal: State;
	readonly control?: WalkControl;
};

type Reducer<State> = (input: {
	readonly previous: State;
	readonly node: AstNode;
	readonly depth: number;
}) => FoldStep<State>;

type FoldProgress<State> = {
	readonly result: State;
	readonly tasks: Stack<Task> | null;
};

export function foldAst<State>({
	root,
	initial,
	reduce,
	options = {},
}: {
	readonly root: AstNode;
	readonly initial: State;
	readonly reduce: Reducer<State>;
	readonly options?: WalkOptions;
}): State {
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

type FoldInput<State> = {
	readonly root: AstNode;
	readonly initial: State;
	readonly reduce: Reducer<State>;
	readonly childCursor: (node: AstNode) => ChildCursor | null;
	readonly seen?: Map<AstNode, true>;
};

function foldNodes<State>({
	root,
	initial,
	reduce,
	childCursor,
	seen,
}: FoldInput<State>): State {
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

		const result = reduce({
			previous: traversal.result,
			node: task.node,
			depth: task.depth,
		});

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
