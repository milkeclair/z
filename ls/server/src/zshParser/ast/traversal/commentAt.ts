import { lowerBound } from "../../../util/search";
import type { CommentNode, FileNode } from "..";

export function commentAt(
	file: Pick<FileNode, "comments">,
	offset: number,
): CommentNode | null {
	if (!Number.isSafeInteger(offset)) {
		return null;
	}

	const index = lowerBound(
		file.comments.length,
		(index) => file.comments[index].range.end.offset <= offset,
	);
	const comment = file.comments[index];

	return comment && comment.range.start.offset <= offset ? comment : null;
}
