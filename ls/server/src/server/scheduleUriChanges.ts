import { fileURLToPath } from "node:url";
import { scheduleAnalysis } from "./analysis";
import type { ServerContext } from "./state";

function localFilePaths(uris: readonly string[]): readonly string[] {
	return uris.flatMap((uri) => {
		try {
			return [fileURLToPath(uri)];
		} catch {
			return [];
		}
	});
}

export function scheduleUriChanges(
	context: ServerContext,
	uris: readonly string[],
): void {
	scheduleAnalysis(context, localFilePaths(uris));
}
