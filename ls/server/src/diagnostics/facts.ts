import { literalWord } from "../refreshFunctions/word";
import { again } from "../util/again";
import { appendItems } from "../util/appendItems";
import { collectArray } from "../util/collectArray";
import { done } from "../util/done";
import { loop } from "../util/loop";
import { makeMap } from "../util/makeMap";
import { makeSet } from "../util/makeSet";
import { setEntry } from "../util/setEntry";
import type { ZshFileHydration } from "../zshHydrator";
import type {
	AstNode,
	FunctionDefinitionNode,
	SimpleCommandNode,
} from "../zshParser/ast";
import { foldAst } from "../zshParser/ast/traversal/foldAst";
import { collectDeclarations } from "./collectDeclarations";
import { formatDiagnostics } from "./format";
import { syntaxDiagnostics } from "./syntaxDiagnostics";
import type { Diagnostics } from "./type";
import { unusedArguments } from "./unusedArguments";
import { use } from "./use";
import { wordUsage } from "./wordUsage";

export type Declarations = {
	readonly aliasesByKind: {
		readonly aliases: ReadonlySet<string>;
		readonly globalAliases: ReadonlySet<string>;
		readonly suffixAliases: ReadonlySet<string>;
	};
	readonly autoloads: ReadonlySet<string>;
	readonly builtins: ReadonlySet<string>;
};

export type FileFacts = {
	readonly calls: readonly SimpleCommandNode[];
	readonly base: readonly Diagnostics[];
	readonly declarations: Declarations;
};

export type Usage = {
	readonly definition: FunctionDefinitionNode;
	readonly depth: number;
	readonly references: {
		readonly positions: ReadonlySet<number>;
		readonly names: ReadonlySet<string>;
		readonly all: boolean;
	};
	readonly uncertain: boolean;
};

type Scope = {
	readonly definition: FunctionDefinitionNode;
	readonly depth: number;
};

type FactsProgress = {
	readonly calls: ReadonlyArray<SimpleCommandNode>;
	readonly usages: ReadonlyMap<FunctionDefinitionNode, Usage>;
	readonly active: ReadonlyArray<Scope>;
	readonly declarations: Declarations;
};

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

function collectNodeFacts({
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

export function collectFileFacts(file: ZshFileHydration): FileFacts {
	const initial: FactsProgress = {
		calls: collectArray(),
		usages: makeMap(),
		active: collectArray(),
		declarations: {
			aliasesByKind: {
				aliases: makeSet(),
				globalAliases: makeSet(),
				suffixAliases: makeSet(),
			},
			autoloads: makeSet(),
			builtins: makeSet(),
		},
	};

	const facts = foldAst({
		root: file.syntax.ast,
		initial,
		reduce: ({ previous, node, depth }) => ({
			traversal: collectNodeFacts({ file, previous, node, depth }),
		}),
	});

	const base: readonly Diagnostics[] = [
		...formatDiagnostics(file),
		...[...facts.usages.values()].flatMap(unusedArguments),
		...syntaxDiagnostics(file),
	];

	const sets = facts.declarations;

	return {
		calls: facts.calls,
		base,
		declarations: {
			aliasesByKind: {
				aliases: new Set(sets.aliasesByKind.aliases),
				globalAliases: new Set(sets.aliasesByKind.globalAliases),
				suffixAliases: new Set(sets.aliasesByKind.suffixAliases),
			},
			autoloads: new Set(sets.autoloads),
			builtins: new Set(sets.builtins),
		},
	};
}
