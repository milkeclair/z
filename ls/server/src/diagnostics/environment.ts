import { spawn } from "node:child_process";
import { createIoState } from "../util/ioState";
import { parseShellEnvironment } from "./parseShellEnvironment";

const MAX_OUTPUT_BYTES = 2_097_152;

type ShellSymbols = {
	readonly commands: ReadonlySet<string>;
	readonly builtins: ReadonlySet<string>;
	readonly aliases: ReadonlySet<string>;
	readonly globalAliases: ReadonlySet<string>;
	readonly suffixAliases: ReadonlySet<string>;
	readonly functions: ReadonlySet<string>;
};

export type ShellEnvironment =
	| {
			readonly kind: "available";
			readonly symbols: ShellSymbols;
			readonly commandBuiltins: boolean;
	  }
	| {
			readonly kind: "unavailable";
			readonly reason:
				| "not-started"
				| "spawn"
				| "timeout"
				| "output-limit"
				| "invalid-output";
	  };

const QUERY = [
	"builtin zmodload zsh/parameter || exit 1",
	"builtin rehash",
	"builtin printf '__ZLS_ENV_V1__\\0'",
	`for zlsName in "\${(@k)commands}"; do builtin printf "command\\0%s\\0" "$zlsName"; done`,
	`for zlsName in "\${(@k)builtins}"; do builtin printf "builtin\\0%s\\0" "$zlsName"; done`,
	`for zlsName in "\${(@k)aliases}"; do builtin printf "alias\\0%s\\0" "$zlsName"; done`,
	`for zlsName in "\${(@k)galiases}"; do builtin printf "global-alias\\0%s\\0" "$zlsName"; done`,
	`for zlsName in "\${(@k)saliases}"; do builtin printf "suffix-alias\\0%s\\0" "$zlsName"; done`,
	`for zlsName in "\${(@k)functions}"; do builtin printf "function\\0%s\\0" "$zlsName"; done`,
	'if [[ -o POSIX_BUILTINS ]]; then builtin printf "option\\0command-builtins\\0"; fi',
	"builtin printf '__ZLS_ENV_END__\\0'",
].join("\n");

export type SymbolTables = {
	readonly commands: ReadonlySet<string>;
	readonly builtins: ReadonlySet<string>;
	readonly aliases: ReadonlySet<string>;
	readonly functions: ReadonlySet<string>;
	readonly globalAliases: ReadonlySet<string>;
	readonly suffixAliases: ReadonlySet<string>;
};

type ProbeState = {
	readonly bytes: number;
	readonly settled: boolean;
	readonly output: readonly Buffer[];
};

function stopProbe(child: import("node:child_process").ChildProcess): void {
	if (!child.pid) {
		return;
	}

	try {
		if (process.platform === "win32") {
			child.kill("SIGKILL");
		} else {
			process.kill(-child.pid, "SIGKILL");
		}
	} catch {
		child.kill("SIGKILL");
	}
}

export function readShellEnvironment({
	env = process.env,
	timeoutMs = 3000,
	maxBytes = MAX_OUTPUT_BYTES,
}: {
	readonly env?: NodeJS.ProcessEnv;
	readonly timeoutMs?: number;
	readonly maxBytes?: number;
} = {}): Promise<ShellEnvironment> {
	return new Promise((resolve) => {
		const child = spawn("zsh", ["-ic", QUERY], {
			env,
			stdio: ["ignore", "pipe", "pipe"],
			detached: process.platform !== "win32",
		});
		const probeState = createIoState<ProbeState>({
			bytes: 0,
			settled: false,
			output: [],
		});

		const stop = () => stopProbe(child);

		function finish(result: ShellEnvironment): void {
			if (probeState.read().settled) {
				return;
			}

			probeState.replace({ ...probeState.read(), settled: true });
			clearTimeout(timer);
			process.removeListener("exit", stop);
			stop();
			resolve(result);
		}

		function receive(buffer: Buffer, stream: "stdout" | "stderr"): void {
			const previous = probeState.read();
			const current = { ...previous, bytes: previous.bytes + buffer.length };
			probeState.replace(current);

			if (current.bytes > maxBytes) {
				finish({ kind: "unavailable", reason: "output-limit" });
			} else if (stream === "stdout" && !current.settled) {
				probeState.replace({ ...current, output: [...current.output, buffer] });
			}
		}
		process.once("exit", stop);
		const timer = setTimeout(
			() => finish({ kind: "unavailable", reason: "timeout" }),
			timeoutMs,
		);
		child.stdout.on("data", (buffer: Buffer) => receive(buffer, "stdout"));
		child.stderr.on("data", (buffer: Buffer) => receive(buffer, "stderr"));
		child.on("error", () => finish({ kind: "unavailable", reason: "spawn" }));
		child.on("close", (code) =>
			finish(
				code === 0
					? parseShellEnvironment(
							Buffer.concat(probeState.read().output).toString("utf8"),
						)
					: { kind: "unavailable", reason: "invalid-output" },
			),
		);
	});
}
