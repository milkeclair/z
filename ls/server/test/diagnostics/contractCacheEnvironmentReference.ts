import { emptyShellEnvironment } from "../../src/diagnostics/emptyShellEnvironment";
import type { ShellEnvironment } from "../../src/diagnostics/environment";
import { createIoState } from "../../src/util/ioState";

export const environmentReference = createIoState<ShellEnvironment>(
	emptyShellEnvironment(),
);
