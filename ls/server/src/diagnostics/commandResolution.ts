import type { WordNode } from "../zshParser/ast";
import type { ShellEnvironment } from "./environment";
import type { Declarations } from "./facts";

export type ResolutionContext = Declarations & {
	readonly environment: ShellEnvironment;
	readonly projectRoot: string;
};

export function isAliasReference({
	name,
	word,
	context,
}: {
	readonly name: string;
	readonly word: Pick<WordNode, "quoting" | "raw">;
	readonly context: Pick<ResolutionContext, "environment" | "aliasesByKind">;
}): boolean {
	if (word.quoting.quoted || word.raw !== name) {
		return false;
	}

	const environment = context.environment;
	const suffix = name.slice(name.lastIndexOf(".") + 1);

	return (
		context.aliasesByKind.aliases.has(name) ||
		context.aliasesByKind.globalAliases.has(name) ||
		(name.includes(".") && context.aliasesByKind.suffixAliases.has(suffix)) ||
		(environment.kind === "available" &&
			(environment.symbols.aliases.has(name) ||
				environment.symbols.globalAliases.has(name) ||
				(name.includes(".") && environment.symbols.suffixAliases.has(suffix))))
	);
}
