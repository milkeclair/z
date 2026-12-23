import { collectArray } from "../util/collectArray";
import { makeMap } from "../util/makeMap";
import { makeSet } from "../util/makeSet";
import type { ZshFileHydration } from "../zshHydrator";
import type {
	FunctionDefinitionNode,
	SimpleCommandNode,
} from "../zshParser/ast";
import { foldAst } from "../zshParser/ast/traversal/foldAst";
import { collectNodeFacts } from "./collectNodeFacts";
import { formatDiagnostics } from "./format";
import { syntaxDiagnostics } from "./syntaxDiagnostics";
import type { Diagnostics } from "./type";
import { unusedArguments } from "./unusedArguments";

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

export type FactsProgress = {
	readonly calls: ReadonlyArray<SimpleCommandNode>;
	readonly usages: ReadonlyMap<FunctionDefinitionNode, Usage>;
	readonly active: ReadonlyArray<Scope>;
	readonly declarations: Declarations;
};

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
