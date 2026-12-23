import type { CodeProgram } from "../../embeddedCode";
import { appendItems } from "../../util/appendItems";
import type { AstNode } from "../../zshParser/ast";
import { add } from "./add";
import type { Progress } from "./spans";

function wordType(isQuoted: boolean, isNumber: boolean) {
	if (isQuoted) {
		return "string";
	}

	return isNumber ? "number" : "parameter";
}

export function classify({
	progress,
	node,
	program,
	maxSpans,
}: {
	readonly progress: Progress;
	readonly node: AstNode;
	readonly program: CodeProgram;
	readonly maxSpans: number;
}): Progress {
	if (node.kind === "word") {
		const number =
			node.raw.length > 0 &&
			[...node.raw].every((char) => char >= "0" && char <= "9");

		return add({
			progress: { ...progress, words: appendItems(progress.words, node.range) },
			range: node.range,
			style: { type: wordType(node.quoting.quoted, number), priority: 10 },
			program,
			maxSpans,
		});
	}

	if (node.kind === "functionDefinition") {
		return node.header.names.reduce(
			(current, name) =>
				add({
					progress: current,
					range: name.range,
					style: { type: "function", priority: 30 },
					program,
					maxSpans,
				}),
			progress,
		);
	}

	const style = tokenStyle(node.kind);

	return style
		? add({ progress, range: node.range, style, program, maxSpans })
		: progress;
}

function tokenStyle(kind: AstNode["kind"]) {
	switch (kind) {
		case "commandName":
			return { type: "function", priority: 30 } as const;
		case "variableReference":
		case "parameterExpansion":
		case "variableName":
			return { type: "variable", priority: 40 } as const;
		case "precommandModifier":
		case "pipelineModifier":
		case "pipelineTiming":
			return { type: "keyword", priority: 20 } as const;
		default:
			return null;
	}
}
