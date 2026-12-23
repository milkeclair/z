import { performance } from "node:perf_hooks";
import { queueAnalysis } from "../connection/analysis";
import { analysisDelay } from "../connection/analysisDelay";
import { flushAnalysis } from "./flushAnalysis";
import type { ServerContext } from "./state";

export function scheduleAnalysis(
	context: ServerContext,
	changedPaths: readonly string[] | undefined,
): void {
	const { serverState, connection } = context;

	const current = serverState.read();

	if (current.lifecycle.stopped) {
		return;
	}

	const now = performance.now();
	const pendingAnalysis = queueAnalysis({
		previous: current.schedule.pendingAnalysis,
		changedPaths: current.client.watcherReady ? changedPaths : undefined,
		now,
	});
	clearTimeout(current.schedule.analysisTimer);
	const timer = setTimeout(
		() => {
			try {
				flushAnalysis(context);
			} catch (error: unknown) {
				connection.console.error("Analysis refresh failed: " + String(error));
			}
		},
		analysisDelay(pendingAnalysis, now),
	);
	serverState.replace({
		...current,
		schedule: { ...current.schedule, pendingAnalysis, analysisTimer: timer },
	});
}
