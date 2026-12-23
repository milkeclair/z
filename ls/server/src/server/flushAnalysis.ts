import { refreshAnalysis } from "./refreshAnalysis";
import type { ServerContext } from "./state";

export function flushAnalysis(context: ServerContext): void {
	const { serverState } = context;

	const current = serverState.read();
	clearTimeout(current.schedule.analysisTimer);
	serverState.update((previous) => ({
		...previous,
		schedule: { ...previous.schedule, analysisTimer: undefined },
	}));

	if (!current.schedule.pendingAnalysis) {
		return;
	}

	refreshAnalysis({
		context,
		root: current.workspace.projectRoot,
		changedPaths: current.schedule.pendingAnalysis.changedPaths,
	});
	serverState.update((previous) => ({
		...previous,
		schedule: { ...previous.schedule, pendingAnalysis: null },
	}));
}
