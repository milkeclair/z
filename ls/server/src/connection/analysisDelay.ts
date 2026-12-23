import type { PendingAnalysis } from "./analysis";

const DEBOUNCE_MS = 50;

const MAX_DELAY_MS = 200;

export function analysisDelay(pending: PendingAnalysis, now: number): number {
	return Math.max(0, Math.min(DEBOUNCE_MS, pending.since + MAX_DELAY_MS - now));
}
