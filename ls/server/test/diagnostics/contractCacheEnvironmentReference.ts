import { emptyShellEnvironment } from "../../src/diagnostics/emptyShellEnvironment";
import type { ShellEnvironment } from "../../src/diagnostics/environment";
import { createIOState } from "../../src/util/ioState";

export const environmentReference = createIOState<ShellEnvironment>(
	emptyShellEnvironment(),
);
