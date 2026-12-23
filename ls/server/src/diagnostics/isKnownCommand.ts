import fs from "node:fs";
import path from "node:path";
import type { SimpleCommandNode } from "../zshParser/ast";
import type { ResolutionContext } from "./commandResolution";

function isExecutablePath(
	name: string,
	context: Pick<ResolutionContext, "projectRoot">,
): boolean | null {
	if (!name.includes("/")) {
		return null;
	}

	const absolute = path.isAbsolute(name);

	if (!absolute && !context.projectRoot) {
		return null;
	}

	const filename = absolute ? name : path.resolve(context.projectRoot, name);

	try {
		if (!fs.statSync(filename).isFile()) {
			return path.isAbsolute(name) ? false : null;
		}

		fs.accessSync(filename, fs.constants.X_OK);

		return true;
	} catch {
		return path.isAbsolute(name) ? false : null;
	}
}

export function isKnownCommand({
	name,
	command,
	context,
}: {
	readonly name: string;
	readonly command: Pick<SimpleCommandNode, "prefix">;
	readonly context: ResolutionContext;
}): boolean | null {
	const environment = context.environment;

	if (environment.kind !== "available") {
		return null;
	}

	const builtin = command.prefix.precommandModifiers.some(
		(modifier) => modifier.type === "builtin",
	);
	const knownBuiltin =
		environment.symbols.builtins.has(name) || context.builtins.has(name);

	if (builtin) {
		return knownBuiltin;
	}

	const commandOnly = command.prefix.precommandModifiers.some(
		(modifier) => modifier.type === "command",
	);

	if (
		command.prefix.precommandModifiers.some(
			(modifier) =>
				modifier.type === "command" &&
				modifier.options.some((option) => option.name.includes("p")),
		)
	) {
		return null;
	}

	if (!commandOnly && environment.symbols.functions.has(name)) {
		return true;
	}

	if (name.includes("/")) {
		return isExecutablePath(name, context);
	}

	return (
		environment.symbols.commands.has(name) ||
		((!commandOnly || environment.commandBuiltins) && knownBuiltin) ||
		(!commandOnly &&
			(environment.symbols.functions.has(name) || context.autoloads.has(name)))
	);
}
