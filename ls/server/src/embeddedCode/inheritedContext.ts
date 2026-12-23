import type { ResolutionContext } from "../diagnostics/calls";
import type { Declarations } from "../diagnostics/facts";

export function inheritedContext(
	parent: ResolutionContext,
	declarations: Declarations,
): ResolutionContext {
	return {
		...parent,
		aliasesByKind: {
			aliases: declarations.aliasesByKind.aliases.size
				? new Set([
						...parent.aliasesByKind.aliases,
						...declarations.aliasesByKind.aliases,
					])
				: parent.aliasesByKind.aliases,
			globalAliases: declarations.aliasesByKind.globalAliases.size
				? new Set([
						...parent.aliasesByKind.globalAliases,
						...declarations.aliasesByKind.globalAliases,
					])
				: parent.aliasesByKind.globalAliases,
			suffixAliases: declarations.aliasesByKind.suffixAliases.size
				? new Set([
						...parent.aliasesByKind.suffixAliases,
						...declarations.aliasesByKind.suffixAliases,
					])
				: parent.aliasesByKind.suffixAliases,
		},
		autoloads: declarations.autoloads.size
			? new Set([...parent.autoloads, ...declarations.autoloads])
			: parent.autoloads,
		builtins: declarations.builtins.size
			? new Set([...parent.builtins, ...declarations.builtins])
			: parent.builtins,
	};
}
