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

	if (!current.supportsRefresh) {
		return;
	}

	clearTimeout(current.diagnosticsTimer);
	const timer = setTimeout(() => {
		serverState.update((previous) => ({
			...previous,
			diagnosticsTimer: undefined,
		}));
		void connection.languages.diagnostics.refresh().catch((error: unknown) => {
			connection.console.warn("Diagnostic refresh failed: " + String(error));
		});
	}, REFRESH_DELAY_MS);
	serverState.update((previous) => ({ ...previous, diagnosticsTimer: timer }));
}

function refreshAnalysis({
	context,
	root = context.serverState.read().projectRoot,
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
		previous: current.snapshot,
		changedPaths: current.watcherReady ? changedPaths : undefined,
	});
	const diagnosticSnapshot = refreshDiagnosticSnapshot({
		snapshot,
		environment: current.environment,
		previous: current.diagnosticSnapshot,
	});
	serverState.replace({
		...current,
		snapshot,
		diagnosticSnapshot,
		projectRoot: root,
	});
	scheduleDiagnosticsRefresh(context);
}

export function flushAnalysis(context: ServerContext): void {
	const { serverState } = context;

	const current = serverState.read();
	clearTimeout(current.analysisTimer);
	serverState.update((previous) => ({ ...previous, analysisTimer: undefined }));

	if (!current.pendingAnalysis) {
		return;
	}

	refreshAnalysis({
		context,
		root: current.projectRoot,
		changedPaths: current.pendingAnalysis.changedPaths,
	});
	serverState.update((previous) => ({ ...previous, pendingAnalysis: null }));
}

export function scheduleAnalysis(
	context: ServerContext,
	changedPaths: readonly string[] | undefined,
): void {
	const { serverState, connection } = context;

	const current = serverState.read();

	if (current.stopped) {
		return;
	}

	const now = performance.now();
	const pendingAnalysis = queueAnalysis({
		previous: current.pendingAnalysis,
		changedPaths: current.watcherReady ? changedPaths : undefined,
		now,
	});
	clearTimeout(current.analysisTimer);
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
	serverState.replace({ ...current, pendingAnalysis, analysisTimer: timer });
}

export function refreshAll(
	context: ServerContext,
	root = context.serverState.read().projectRoot,
): void {
	const { serverState } = context;

	clearTimeout(serverState.read().analysisTimer);
	serverState.update((previous) => ({ ...previous, analysisTimer: undefined }));
	refreshAnalysis({ context, root });
	serverState.update((previous) => ({ ...previous, pendingAnalysis: null }));
}
