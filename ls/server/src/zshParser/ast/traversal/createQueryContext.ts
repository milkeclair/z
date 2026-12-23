import type { FileNode, FunctionDefinitionNode } from "..";
import { findAll } from "./findAll";
import type { DocContext, QueryContext } from "./query";

export function createQueryContext(
	file: FileNode,
	definitions?: readonly FunctionDefinitionNode[],
): QueryContext {
	const entries =
		file.comments.length === 0
			? []
			: (
					definitions ?? findAll({ root: file, kind: "functionDefinition" })
				).flatMap((target) => {
					const docBlock = target.header.leadingDoc;

					if (!docBlock) {
						return [];
					}

					const context: DocContext = { docBlock, target };

					return docBlock.comments.map(
						(comment): readonly [number, DocContext] => [
							comment.range.start.offset,
							context,
						],
					);
				});

	return { file, documentationByOffset: new Map(entries) };
}
