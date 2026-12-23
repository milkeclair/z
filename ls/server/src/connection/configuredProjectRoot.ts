import os from "os";
import path from "path";

export function configuredProjectRoot(
	workspaceRoot: string,
	fallback: string,
): string {
	if (workspaceRoot) {
		return workspaceRoot;
	}

	if (!fallback) {
		return "";
	}

	if (fallback === "~") {
		return os.homedir();
	}

	return path.resolve(
		fallback.startsWith("~/")
			? path.join(os.homedir(), fallback.slice(2))
			: fallback,
	);
}
