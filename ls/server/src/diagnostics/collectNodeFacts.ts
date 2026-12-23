import { literalWord } from "../refreshFunctions/word";
import { again } from "../util/again";
import { appendItems } from "../util/appendItems";
import { done } from "../util/done";
import { loop } from "../util/loop";
import { makeSet } from "../util/makeSet";
import { setEntry } from "../util/setEntry";
import type { ZshFileHydration } from "../zshHydrator";
import type { AstNode, FunctionDefinitionNode } from "../zshParser/ast";
import { collectDeclarations } from "./collectDeclarations";
import type { FactsProgress, Usage } from "./facts";
import { use } from "./use";
import { wordUsage } from "./wordUsage";

function scopeUsage({
	file,
	definition,
	depth,
}: {
	readonly file: Pick<ZshFileHydration, "diagnostics">;
	readonly definition: FunctionDefinitionNode;
	readonly depth: number;
}): Usage {
	return {
		definition,
		depth,
		references: { positions: makeSet(), names: makeSet(), all: false },
		uncertain:
			file.diagnostics.parserDiagnostics.length > 0 ||
			file.diagnostics.lexerDiagnostics.length > 0,
	};
}

function enterFunctionScope({
	file,
	previous,
	node,
	depth,
}: {
	readonly file: ZshFileHydration;
	readonly previous: FactsProgress;
	readonly node: AstNode;
	readonly depth: number;
}): FactsProgress {
	const active = loop(previous.active, (scopes) => {
		const last = scopes.at(-1);

		return last && last.depth >= depth
			? again(scopes.slice(0, -1))
			: done(scopes);
	});
	const scoped: FactsProgress =
		node.kind === "functionDefinition"
			? {
					...previous,
					active: appendItems(active, { definition: node, depth }),
					usages: setEntry({
						map: previous.usages,
						key: node,
						value: scopeUsage({ file, definition: node, depth }),
					}),
				}
			: { ...previous, active };

	return scoped;
}

function argumentUsage(usage: Usage, node: AstNode): Usage {
	const named =
		node.kind === "simpleCommand" &&
		node.invocation.commandName &&
		literalWord(node.invocation.commandName.word) === "z.arg.named"
			? node.invocation.arguments[0] &&
				literalWord(node.invocation.arguments[0])
			: null;
	const read = named ? use(usage, named) : usage;
	const words = node.kind === "word" ? wordUsage(node, read) : read;
	const uncertain =
		node.kind === "opaqueCommand" ||
		node.kind === "unknown" ||
		(node.kind === "hereDocument" && !node.marker.quoted);

	return uncertain ? { ...words, uncertain: true } : words;
}

export function collectNodeFacts({
	file,
	previous,
	node,
	depth,
}: {
	readonly file: ZshFileHydration;
	readonly previous: FactsProgress;
	readonly node: AstNode;
	readonly depth: number;
}): FactsProgress {
	const scoped = enterFunctionScope({ file, previous, node, depth });

	const current = scoped.active.at(-1);
	const declared: FactsProgress =
		node.kind === "simpleCommand"
			? {
					...scoped,
					calls: node.invocation.commandName
						? appendItems(scoped.calls, node)
						: scoped.calls,
					declarations: collectDeclarations(node, scoped.declarations),
				}
			: scoped;
	const usage = current && declared.usages.get(current.definition);

	if (!usage) {
		return declared;
	}

	return {
		...declared,
		usages: setEntry({
			map: declared.usages,
			key: usage.definition,
			value: argumentUsage(usage, node),
		}),
	};
}
