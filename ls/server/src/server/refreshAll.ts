import { refreshAnalysis } from "./refreshAnalysis";
import type { ServerContext } from "./state";

export function refreshAll(
	context: ServerContext,
	root = context.serverState.read().workspace.projectRoot,
): void {
	const { serverState } = context;

	clearTimeout(serverState.read().schedule.analysisTimer);
	serverState.update((previous) => ({
		...previous,
		schedule: { ...previous.schedule, analysisTimer: undefined },
	}));
	refreshAnalysis({ context, root });
	serverState.update((previous) => ({
		...previous,
		schedule: { ...previous.schedule, pendingAnalysis: null },
	}));
}
