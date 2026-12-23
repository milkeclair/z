import { protocolRange } from "../connection/ast/cursor";
import { literalWord } from "../refreshFunctions/word";
import {
	addValue,
	appendItems,
	collectArray,
	makeMap,
	makeSet,
	setEntry,
	unionValues,
} from "../util/collections";
import { again, done, loop } from "../util/loop";
import { DiagnosticSeverity } from "../vscode_type";
import type { ZshFileHydration } from "../zshHydrator";
import { documentationOf } from "../zshHydrator";
import type {
	AstNode,
	FunctionDefinitionNode,
	SimpleCommandNode,
	WordNode,
} from "../zshParser/ast";
import { foldAst } from "../zshParser/ast";
import { formatDiagnostics } from "./format";
import { moduleBuiltins } from "./modules";
import type { Diagnostics } from "./type";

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

type Usage = {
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

function identifier(name: string): boolean {
	return (
		name.length > 0 &&
		[...name].every(
			(char, index) =>
				char === "_" ||
				(char >= "a" && char <= "z") ||
				(char >= "A" && char <= "Z") ||
				(index > 0 && char >= "0" && char <= "9"),
		)
	);
}

export function simpleParameter(raw: string): string | null {
	const name =
		raw[1] === "{" && raw.endsWith("}") ? raw.slice(2, -1) : raw.slice(1);

	if (!raw.startsWith("$")) {
		return null;
	}

	if (
		name === "@" ||
		name === "*" ||
		identifier(name) ||
		(name.length > 0 && [...name].every((char) => char >= "0" && char <= "9"))
	) {
		return name;
	}

	const bracket = name.indexOf("[");

	return bracket > 0 &&
		name.endsWith("]") &&
		identifier(name.slice(0, bracket)) &&
		identifier(name.slice(bracket + 1, -1))
		? name.slice(bracket + 1, -1)
		: null;
}

function use(usage: Usage, name: string): Usage {
	if (name === "@" || name === "*") {
		return { ...usage, references: { ...usage.references, all: true } };
	}

	return [...name].every((char) => char >= "0" && char <= "9")
		? {
				...usage,
				references: {
					...usage.references,
					positions: addValue(usage.references.positions, Number(name)),
				},
			}
		: {
				...usage,
				references: {
					...usage.references,
					names: addValue(usage.references.names, name),
				},
			};
}

function wordUsage(word: WordNode, usage: Usage): Usage {
	return word.parts.reduce((previous, part) => {
		if (part.kind === "variableReference") {
			const current = use(previous, part.name.value);
			const rest = word.raw.slice(
				part.range.end.offset - word.range.start.offset,
			);
			const close = rest.indexOf("]");

			return rest.startsWith("[") &&
				close > 1 &&
				identifier(rest.slice(1, close))
				? use(current, rest.slice(1, close))
				: current;
		}

		if (part.kind === "parameterExpansion") {
			const name = simpleParameter(part.raw);

			return name === null
				? { ...previous, uncertain: true }
				: use(previous, name);
		}

		return part.kind === "arithmeticExpansion"
			? { ...previous, uncertain: true }
			: previous;
	}, usage);
}

function collectDeclarations(
	command: SimpleCommandNode,
	sets: Declarations,
): Declarations {
	const name =
		command.invocation.commandName &&
		literalWord(command.invocation.commandName.word);

	if (name === "autoload") {
		const names = command.invocation.arguments.flatMap((word) => {
			const value = literalWord(word);

			return value && !value.startsWith("-") && !value.startsWith("+")
				? [value.slice(value.lastIndexOf("/") + 1)]
				: [];
		});

		return { ...sets, autoloads: unionValues(sets.autoloads, names) };
	}

	if (name === "zmodload") {
		return {
			...sets,
			builtins: unionValues(sets.builtins, moduleBuiltins(command)),
		};
	}

	if (name !== "alias") {
		return sets;
	}

	type Target = "aliases" | "globalAliases" | "suffixAliases";

	return command.invocation.arguments.reduce<{
		readonly target: Target;
		readonly sets: Declarations;
	}>(
		(previous, word) => {
			const value = literalWord(word);

			if (!value) {
				return previous;
			}

			if (value.startsWith("-")) {
				const target = value.includes("s")
					? "suffixAliases"
					: value.includes("g")
						? "globalAliases"
						: previous.target;

				return { ...previous, target };
			}

			const equals = value.indexOf("=");

			return equals > 0
				? {
						...previous,
						sets: {
							...previous.sets,
							aliasesByKind: {
								...previous.sets.aliasesByKind,
								[previous.target]: addValue(
									previous.sets.aliasesByKind[previous.target],
									value.slice(0, equals),
								),
							},
						},
					}
				: previous;
		},
		{ target: "aliases", sets },
	).sets;
}

function scopeUsage({
	file,
	definition,
	depth,
}: {
	readonly file: ZshFileHydration;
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

function unusedArguments(usage: Usage): readonly Diagnostics[] {
	if (usage.references.all || usage.uncertain) {
		return [];
	}

	return (documentationOf(usage.definition)?.sections.parameters ?? []).flatMap(
		(parameter): readonly Diagnostics[] => {
			const used =
				parameter.kind === "positionalParameterDoc"
					? usage.references.positions.has(parameter.position)
					: parameter.kind === "namedParameterDoc"
						? usage.references.names.has(parameter.name)
						: false;

			if (used) {
				return [];
			}

			const name =
				parameter.kind === "positionalParameterDoc"
					? "$" + parameter.position
					: parameter.kind === "namedParameterDoc"
						? parameter.name
						: "$" + parameter.parameter;

			return [
				{
					severity: DiagnosticSeverity.Warning,
					code: "unused-argument",
					range: protocolRange(parameter.annotation.markerRange),
					message: "Argument '" + name + "' is never used.",
					source: "z-ls",
				},
			];
		},
	);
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

function syntaxDiagnostics(file: ZshFileHydration): readonly Diagnostics[] {
	return [
		...file.diagnostics.lexerDiagnostics.map(
			(diagnostic): Diagnostics => ({
				severity: DiagnosticSeverity.Error,
				code: diagnostic.kind,
				range: protocolRange(diagnostic.range),
				message: diagnostic.message,
				source: "z-ls/lexer",
			}),
		),
		...file.diagnostics.parserDiagnostics.map(
			(diagnostic): Diagnostics => ({
				severity: DiagnosticSeverity.Error,
				code: diagnostic.kind,
				range: protocolRange(diagnostic.range),
				message: diagnostic.message,
				source: "z-ls/parser",
			}),
		),
		...file.diagnostics.hydrationDiagnostics.map(
			(diagnostic): Diagnostics => ({
				severity: DiagnosticSeverity.Warning,
				code: diagnostic.kind,
				range: protocolRange(diagnostic.range),
				message: diagnostic.message,
				source: "z-ls/documentation",
			}),
		),
	];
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

	const facts = foldAst(file.syntax.ast, initial, (previous, node, depth) => ({
		traversal: collectNodeFacts({ file, previous, node, depth }),
	}));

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
