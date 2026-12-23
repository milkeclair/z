import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { analysisDelay, queueAnalysis } from "../connection/analysis";
import { refreshDiagnosticSnapshot } from "../diagnostics/snapshot";
import { refreshFunctionSnapshot } from "../refreshFunctions/main";
import type { ServerContext } from "./state";

const REFRESH_DELAY_MS = 500;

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

function scheduleDiagnosticsRefresh(context: ServerContext): void {
	const { serverState, connection } = context;

	const current = serverState.read();

	if (!current.client.supportsRefresh) {
		return;
	}

	clearTimeout(current.schedule.diagnosticsTimer);
	const timer = setTimeout(() => {
		serverState.update((previous) => ({
			...previous,
			schedule: { ...previous.schedule, diagnosticsTimer: undefined },
		}));
		void connection.languages.diagnostics.refresh().catch((error: unknown) => {
			connection.console.warn("Diagnostic refresh failed: " + String(error));
		});
	}, REFRESH_DELAY_MS);
	serverState.update((previous) => ({
		...previous,
		schedule: { ...previous.schedule, diagnosticsTimer: timer },
	}));
}

function refreshAnalysis({
	context,
	root = context.serverState.read().workspace.projectRoot,
	changedPaths,
}: {
	readonly context: ServerContext;
	readonly root?: string;
	readonly changedPaths?: readonly string[];
}): void {
	const { serverState, documents } = context;

	const current = serverState.read();
	const snapshot = refreshFunctionSnapshot({
		projectRoot: root,
		documents,
		previous: current.analysis.snapshot,
		changedPaths: current.client.watcherReady ? changedPaths : undefined,
	});
	const diagnosticSnapshot = refreshDiagnosticSnapshot({
		snapshot,
		environment: current.analysis.environment,
		previous: current.analysis.diagnosticSnapshot,
	});
	serverState.replace({
		...current,
		analysis: { ...current.analysis, snapshot, diagnosticSnapshot },
		workspace: { ...current.workspace, projectRoot: root },
	});
	scheduleDiagnosticsRefresh(context);
}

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
