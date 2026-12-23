import type { SimpleCommandNode } from "../zshParser/ast";

export function functionCommand(
	command: Pick<SimpleCommandNode, "prefix">,
): boolean {
	return !command.prefix.precommandModifiers.some(
		(modifier) => modifier.type === "builtin" || modifier.type === "command",
	);
}
