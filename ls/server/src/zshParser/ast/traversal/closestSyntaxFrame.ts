import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { pushStack, type Stack } from "../../../util/stack";
import type { AstNode, FileNode } from "..";
import { syntaxChildCursor } from "./children";
import { contains } from "./contains";
import { positionScore } from "./positionScore";
import type { PositionFrame } from "./query";

function betterPosition(
	candidate: Pick<PositionFrame, "score" | "depth">,
	best: Pick<PositionFrame, "score" | "depth">,
): boolean {
	if (candidate.score.owned !== best.score.owned) {
		return candidate.score.owned;
	}

	if (!candidate.score.owned && candidate.score.start !== best.score.start) {
		return candidate.score.start > best.score.start;
	}

	const width = candidate.score.end - candidate.score.start;
	const previousWidth = best.score.end - best.score.start;

	return (
		width < previousWidth ||
		(width === previousWidth && candidate.depth > best.depth)
	);
}

function childPositionFrame({
	parent,
	node,
	offset,
}: {
	readonly parent: PositionFrame;
	readonly node: AstNode;
	readonly offset: number;
}): PositionFrame {
	const score = positionScore(node, offset);
	const inherited =
		!score.owned &&
		parent.score.owned &&
		score.start === parent.score.start &&
		score.end === parent.score.end;
	const child: PositionFrame = {
		node: node,
		children: syntaxChildCursor(node),
		depth: parent.depth + 1,
		parent,
		score: inherited ? { ...score, owned: true } : score,
	};

	return child;
}

export function closestSyntaxFrame(
	file: FileNode,
	offset: number,
): PositionFrame {
	const first: PositionFrame = {
		node: file,
		children: syntaxChildCursor(file),
		depth: 0,
		parent: null,
		score: positionScore(file, offset),
	};
	const initial: {
		readonly stack: Stack<PositionFrame> | null;
		readonly best: PositionFrame;
	} = {
		stack: pushStack(first),
		best: first,
	};
	const best = loop<typeof initial, PositionFrame>(initial, (progress) => {
		const stack = progress.stack;

		if (!stack) {
			return done(progress.best);
		}

		const parent = stack.value;
		const candidate = parent.children;

		if (!candidate) {
			return again({ ...progress, stack: stack.next });
		}

		const advanced = { ...parent, children: candidate.tail() };
		const remaining = pushStack(advanced, stack.next);

		if (!contains(candidate.node, offset)) {
			return again({ ...progress, stack: remaining });
		}

		const child = childPositionFrame({ parent, node: candidate.node, offset });

		return again({
			stack: pushStack(child, remaining),
			best: betterPosition(child, progress.best) ? child : progress.best,
		});
	});

	return best;
}
