import type { ResolutionContext } from "../diagnostics/calls";
import type { ShellEnvironment } from "../diagnostics/environment";
import type { Declarations, FileFacts } from "../diagnostics/facts";

function sameSet(
	left: ReadonlySet<string>,
	right: ReadonlySet<string>,
): boolean {
	return (
		left.size === right.size && [...left].every((value) => right.has(value))
	);
}

export function resolutionContext({
	facts,
	environment,
	projectRoot,
	previous,
}: {
	readonly facts: readonly FileFacts[];
	readonly environment: ShellEnvironment;
	readonly projectRoot: string;
	readonly previous: ResolutionContext;
}): ResolutionContext {
	const declarations: Declarations = {
		aliasesByKind: {
			aliases: new Set(
				facts.flatMap((file) => [...file.declarations.aliasesByKind.aliases]),
			),
			globalAliases: new Set(
				facts.flatMap((file) => [
					...file.declarations.aliasesByKind.globalAliases,
				]),
			),
			suffixAliases: new Set(
				facts.flatMap((file) => [
					...file.declarations.aliasesByKind.suffixAliases,
				]),
			),
		},
		autoloads: new Set(
			facts.flatMap((file) => [...file.declarations.autoloads]),
		),
		builtins: new Set(facts.flatMap((file) => [...file.declarations.builtins])),
	};

	if (
		environment === previous.environment &&
		projectRoot === previous.projectRoot &&
		sameSet(
			declarations.aliasesByKind.aliases,
			previous.aliasesByKind.aliases,
		) &&
		sameSet(
			declarations.aliasesByKind.globalAliases,
			previous.aliasesByKind.globalAliases,
		) &&
		sameSet(
			declarations.aliasesByKind.suffixAliases,
			previous.aliasesByKind.suffixAliases,
		) &&
		sameSet(declarations.autoloads, previous.autoloads) &&
		sameSet(declarations.builtins, previous.builtins)
	) {
		return previous;
	}

	return { ...declarations, environment, projectRoot };
}
