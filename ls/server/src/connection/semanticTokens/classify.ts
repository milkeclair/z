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

	if (node.kind === "commandName") {
		return add({
			progress,
			range: node.range,
			style: { type: "function", priority: 30 },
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

	if (
		node.kind === "variableReference" ||
		node.kind === "parameterExpansion" ||
		node.kind === "variableName"
	) {
		return add({
			progress,
			range: node.range,
			style: { type: "variable", priority: 40 },
			program,
			maxSpans,
		});
	}

	return node.kind === "precommandModifier" ||
		node.kind === "pipelineModifier" ||
		node.kind === "pipelineTiming"
		? add({
				progress,
				range: node.range,
				style: { type: "keyword", priority: 20 },
				program,
				maxSpans,
			})
		: progress;
}
