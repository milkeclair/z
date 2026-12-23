const DEBOUNCE_MS = 50;
const MAX_DELAY_MS = 200;

export type PendingAnalysis = {
	readonly since: number;
	readonly changedPaths: readonly string[] | undefined;
};

export function queueAnalysis({
	previous,
	changedPaths,
	now,
}: {
	readonly previous: PendingAnalysis | null;
	readonly changedPaths: readonly string[] | undefined;
	readonly now: number;
}): PendingAnalysis {
	return {
		since: previous?.since ?? now,
		changedPaths:
			changedPaths === undefined ||
			(previous && previous.changedPaths === undefined)
				? undefined
				: [...new Set([...(previous?.changedPaths ?? []), ...changedPaths])],
	};
}

export function analysisDelay(pending: PendingAnalysis, now: number): number {
	return Math.max(0, Math.min(DEBOUNCE_MS, pending.since + MAX_DELAY_MS - now));
}
