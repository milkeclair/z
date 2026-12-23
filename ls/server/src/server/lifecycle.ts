import {
	type DidChangeConfigurationParams,
	DidChangeWatchedFilesNotification,
	type InitializeParams,
} from "vscode-languageserver/node";
import { configurationSettings } from "../connection/configurationSettings";
import { configuredProjectRoot } from "../connection/configuredProjectRoot";
import { zInitialize } from "../connection/initialize";
import { startPeriodicRescan } from "../connection/rescan";
import { readShellEnvironment } from "../diagnostics/environment";
import { refreshDiagnosticSnapshot } from "../project/refreshDiagnosticSnapshot";
import { scheduleAnalysis } from "./analysis";
import { flushAnalysis } from "./flushAnalysis";
import { refreshAll } from "./refreshAll";
import { scheduleUriChanges } from "./scheduleUriChanges";
import type { ServerContext } from "./state";

async function initializeServer(
	context: ServerContext,
	params: InitializeParams,
) {
	const { serverState, connection } = context;

	const initialized = zInitialize(params);
	serverState.update((previous) => ({
		...previous,
		workspace: {
			...previous.workspace,
			projectRoot: initialized.projectRoot,
			workspaceRoot: initialized.workspaceRoot,
		},
		analysis: { ...previous.analysis, snapshot: initialized.snapshot },
	}));
	const environment = await readShellEnvironment();

	if (environment.kind === "unavailable") {
		connection.console.warn(
			"Shell environment unavailable: " + environment.reason,
		);
	}

	const current = serverState.read();
	serverState.replace({
		...current,
		analysis: {
			...current.analysis,
			environment,
			diagnosticSnapshot: refreshDiagnosticSnapshot({
				snapshot: current.analysis.snapshot,
				environment,
			}),
		},
		workspace: {
			...current.workspace,
			showPrivateFunctions:
				initialized.settings.completion.showPrivateFunctions,
		},
		client: {
			...current.client,
			supportsRefresh:
				params.capabilities.workspace?.diagnostics?.refreshSupport === true,
			supportsWatchRegistration:
				params.capabilities.workspace?.didChangeWatchedFiles
					?.dynamicRegistration === true,
		},
	});

	return initialized.serverCapabilities;
}

function startWatching(context: ServerContext) {
	const { serverState, connection } = context;

	const current = serverState.read();

	if (current.lifecycle.stopped) {
		return;
	}

	current.lifecycle.stopRescan?.();
	const stopRescan = startPeriodicRescan(
		() => {
			if (serverState.read().workspace.projectRoot) {
				refreshAll(context);
			}
		},
		(error) =>
			connection.console.error("Periodic rescan failed: " + String(error)),
	);
	serverState.update((previous) => ({
		...previous,
		lifecycle: { ...previous.lifecycle, stopRescan },
	}));

	if (current.client.supportsWatchRegistration) {
		void connection.client
			.register(DidChangeWatchedFilesNotification.type, {
				watchers: [{ globPattern: "**/*.zsh" }],
			})
			.then(() => {
				if (serverState.read().lifecycle.stopped) {
					return;
				}

				refreshAll(context);
				serverState.update((previous) => ({
					...previous,
					client: {
						...previous.client,
						watcherReady:
							previous.workspace.workspaceRoot !== "" &&
							previous.workspace.projectRoot ===
								previous.workspace.workspaceRoot,
					},
				}));
			})
			.catch((error: unknown) =>
				connection.console.warn(
					"File watcher registration failed: " + String(error),
				),
			);
	}
}

function applyConfiguration(
	context: ServerContext,
	params: DidChangeConfigurationParams,
) {
	const { serverState } = context;

	const settings = configurationSettings(params.settings);
	serverState.update((previous) => ({
		...previous,
		workspace: {
			...previous.workspace,
			showPrivateFunctions: settings.completion.showPrivateFunctions,
		},
	}));
	refreshAll(
		context,
		configuredProjectRoot(
			serverState.read().workspace.workspaceRoot,
			settings.zPath,
		),
	);
}

function stopServer(context: ServerContext) {
	const { serverState } = context;

	const current = serverState.read();
	serverState.replace({
		...current,
		lifecycle: { stopped: true, stopRescan: undefined },
		schedule: { ...current.schedule, pendingAnalysis: null },
	});
	current.lifecycle.stopRescan?.();
	clearTimeout(current.schedule.analysisTimer);
	clearTimeout(current.schedule.diagnosticsTimer);
}

function synchronizeDocument(context: ServerContext, uri: string): void {
	if (context.serverState.read().lifecycle.stopped) {
		return;
	}

	scheduleUriChanges(context, [uri]);
	flushAnalysis(context);
}

export function registerServerLifecycle(context: ServerContext): void {
	const { connection, documents } = context;

	connection.onInitialize((params) => initializeServer(context, params));
	connection.onInitialized(() => startWatching(context));
	connection.onDidChangeConfiguration((params) =>
		applyConfiguration(context, params),
	);
	connection.onShutdown(() => stopServer(context));

	connection.onDidChangeWatchedFiles((params) =>
		scheduleUriChanges(
			context,
			params.changes.map((change) => change.uri),
		),
	);
	documents.onDidChangeContent(() => scheduleAnalysis(context, []));
	documents.onDidSave((event) =>
		synchronizeDocument(context, event.document.uri),
	);
	documents.onDidClose((event) =>
		synchronizeDocument(context, event.document.uri),
	);
}
