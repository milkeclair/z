import { castDraft } from "immer";
import { again } from "../../../util/again";
import { produce } from "../../../util/collections";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { pushStack, type Stack } from "../../../util/stack";
import type { AstNode, FileNode } from "..";
import type { ChildCursor } from "./children";
import { getMappedNode } from "./getMappedNode";
import { rebuildNode } from "./rebuildNode";
import { relatedChildCursor } from "./relatedChildCursor";
import { someChild } from "./someChild";

export type NodeMap = ReadonlyMap<AstNode, () => AstNode>;

type Frame = {
	readonly node: AstNode;
	readonly children: ChildCursor | null;
};

/** 関連辺を含む共有ノードを1回だけ変換する。shouldVisitがfalseの部分木は元の参照を保つ。 */
export function mapAst({
	file,
	transform,
	shouldVisit,
}: {
	readonly file: FileNode;
	readonly transform: (node: AstNode) => AstNode;
	readonly shouldVisit?: (node: AstNode) => boolean;
}): FileNode {
	const mapped = new Map<AstNode, () => AstNode>();
	const active = new Set<AstNode>([file]);
	const initial = pushStack<Frame>({
		node: file,
		children: relatedChildCursor(file),
	});

	const result = produce({ mapped, active }, (draft) =>
		transformTree({ initial, draft, transform, shouldVisit }),
	);

	return getMappedNode({ mapped: result.mapped, node: file, kind: "file" });
}

type TransformPlan = {
	readonly initial: Stack<Frame>;
	readonly draft: import("immer").Draft<{
		mapped: Map<AstNode, () => AstNode>;
		active: Set<AstNode>;
	}>;
	readonly transform: (node: AstNode) => AstNode;
	readonly shouldVisit?: (node: AstNode) => boolean;
};

function transformTree({
	initial,
	draft: { mapped, active },
	transform,
	shouldVisit,
}: TransformPlan) {
	loop<Stack<Frame> | null, void>(initial, (stack) => {
		if (!stack) {
			return done(undefined);
		}

		const frame = stack.value;
		const child = frame.children;

		if (child) {
			const frames = pushStack(
				{ ...frame, children: child.tail() },
				stack.next,
			);

			if (shouldVisit && !shouldVisit(child.node)) {
				return again(frames);
			}

			if (active.has(castDraft(child.node))) {
				throw new Error("Cyclic AST ownership");
			}

			if (mapped.has(castDraft(child.node))) {
				return again(frames);
			}

			active.add(castDraft(child.node));

			return again(
				pushStack(
					{ node: child.node, children: relatedChildCursor(child.node) },
					frames,
				),
			);
		}

		finishFrame({ frame, mapped, transform, active });

		return again(stack.next);
	});
}

function finishFrame({
	frame,
	mapped,
	transform,
	active,
}: {
	readonly frame: Frame;
	readonly mapped: TransformPlan["draft"]["mapped"];
	readonly transform: (node: AstNode) => AstNode;
	readonly active: TransformPlan["draft"]["active"];
}) {
	const changed = someChild(
		relatedChildCursor(frame.node),
		(source) => (mapped.get(castDraft(source))?.() ?? source) !== source,
	);
	const node = changed ? rebuildNode(frame.node, mapped) : frame.node;
	const transformed = transform(node);

	if (transformed.kind !== node.kind) {
		throw new Error("AST transformation changed a node kind");
	}

	// 関数を介して保持し、共有ノードをdraftに変換せず元の参照を返す。
	mapped.set(castDraft(frame.node), () => transformed);
	active.delete(castDraft(frame.node));
}
