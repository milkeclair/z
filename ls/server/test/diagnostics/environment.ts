import type { ShellEnvironment } from "../../src/diagnostics/environment";

export const environment: ShellEnvironment = {
	kind: "available",
	symbols: {
		commands: new Set(["cat"]),
		builtins: new Set(["print", ":", "true", "eval", "alias", "zmodload"]),
		aliases: new Set(),
		globalAliases: new Set(),
		suffixAliases: new Set(),
		functions: new Set(),
	},
	commandBuiltins: false,
};
