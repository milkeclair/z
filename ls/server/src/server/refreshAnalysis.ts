import { refreshDiagnosticSnapshot } from "../project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../refreshFunctions/main";
import type { ServerContext } from "./state";

const REFRESH_DELAY_MS = 500;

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

export function refreshAnalysis({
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
