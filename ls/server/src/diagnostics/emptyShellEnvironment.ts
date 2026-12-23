import type { ShellEnvironment } from "./environment";

export function emptyShellEnvironment(): ShellEnvironment {
	return { kind: "unavailable", reason: "not-started" };
}
