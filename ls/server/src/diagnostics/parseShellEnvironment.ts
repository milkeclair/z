import { again } from "../util/again";
import { produce } from "../util/collections";
import { done } from "../util/done";
import { loop } from "../util/loop";
import type { ShellEnvironment, SymbolTables } from "./environment";

const TABLE_NAMES: Readonly<Record<string, keyof SymbolTables | undefined>> = {
	command: "commands",
	builtin: "builtins",
	alias: "aliases",
	function: "functions",
	"global-alias": "globalAliases",
	"suffix-alias": "suffixAliases",
};

export function parseShellEnvironment(output: string): ShellEnvironment {
	const marker = "__ZLS_ENV_V1__" + String.fromCharCode(0);
	const start = output.indexOf(marker);

	if (start < 0) {
		return { kind: "unavailable", reason: "invalid-output" };
	}

	const words = output
		.slice(start + marker.length)
		.split(String.fromCharCode(0));
	const initial = emptyTables();
	const parsed = produce(initial, (draft) => {
		loop<number, void>(0, (index) => {
			return readSymbol({ words, index, draft });
		});
	});

	return parsed.valid
		? {
				symbols: parsed.tables,
				kind: "available",
				commandBuiltins: parsed.commandBuiltins,
			}
		: { kind: "unavailable", reason: "invalid-output" };
}

function emptyTables() {
	const initial: {
		readonly tables: SymbolTables;
		readonly valid: boolean;
		readonly commandBuiltins: boolean;
	} = {
		valid: false,
		commandBuiltins: false,
		tables: {
			commands: new Set(),
			builtins: new Set(),
			aliases: new Set(),
			functions: new Set(),
			globalAliases: new Set(),
			suffixAliases: new Set(),
		},
	};

	return initial;
}

type TableDraft = import("immer").Draft<ReturnType<typeof emptyTables>>;

function readSymbol({
	words,
	index,
	draft,
}: {
	readonly words: readonly string[];
	readonly index: number;
	readonly draft: TableDraft;
}) {
	const kind = words[index];

	if (kind === "__ZLS_ENV_END__") {
		draft.valid = true;

		return done(undefined);
	}

	const name = words[index + 1];

	if (!name) {
		return done(undefined);
	}

	if (kind === "option" && name === "command-builtins") {
		draft.commandBuiltins = true;

		return again(index + 2);
	}

	const table = Object.hasOwn(TABLE_NAMES, kind)
		? TABLE_NAMES[kind]
		: undefined;

	if (!table) {
		return done(undefined);
	}

	draft.tables[table].add(name);

	return again(index + 2);
}
