import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, expect } from "vitest";
import {
	type CompletionItem,
	CompletionRequest,
	createProtocolConnection,
	DidChangeTextDocumentNotification,
	DidOpenTextDocumentNotification,
	ExitNotification,
	InitializedNotification,
	type InitializeParams,
	InitializeRequest,
	RegistrationRequest,
	ShutdownRequest,
} from "vscode-languageserver/node";
import { createIOState } from "../../src/util/ioState";
import { temporaryDirectories } from "./temporaryDirectories";
import { withRequestTimeout } from "./withRequestTimeout";

type LspClientOptions = {
	env?: NodeJS.ProcessEnv;
	rejectWatchRegistration?: boolean;
	preload?: string;
};

type InitializeClientOptions = {
	projectRoot: string;
	supportsRefresh: boolean;
	useWorkspace?: boolean;
};

afterEach(() => {
	temporaryDirectories.cleanup();
});

export function createLspClient({
	env,
	rejectWatchRegistration = false,
	preload,
}: LspClientOptions = {}) {
	const child = spawn(
		process.execPath,
		[
			...(preload ? ["--require", preload] : []),
			path.resolve(__dirname, "../../dist/server.js"),
			"--stdio",
		],
		{
			stdio: "pipe",
			env,
		},
	);
	const trace = createIOState<{
		readonly stderr: string;
		readonly registrations: readonly string[];
		readonly refreshRequests: readonly string[];
	}>({ stderr: "", registrations: [], refreshRequests: [] });
	child.stderr.on("data", (chunk: Buffer) => {
		trace.update((previous) => ({
			...previous,
			stderr: previous.stderr + chunk.toString(),
		}));
	});
	const exited = new Promise<number | null>((resolve) => {
		child.once("exit", (code) => resolve(code));
	});
	const connection = createProtocolConnection(child.stdout, child.stdin);
	connection.onRequest(RegistrationRequest.type, (params) => {
		trace.update((previous) => ({
			...previous,
			registrations: [
				...previous.registrations,
				...params.registrations.map((registration) => registration.method),
			],
		}));

		if (rejectWatchRegistration) {
			throw new Error("watch registration rejected by client");
		}
	});
	connection.onRequest("workspace/diagnostic/refresh", () => {
		trace.update((previous) => ({
			...previous,
			refreshRequests: [...previous.refreshRequests, "refresh"],
		}));
	});
	connection.listen();

	return {
		connection,
		get registrations() {
			return trace.read().registrations;
		},
		get refreshRequests() {
			return trace.read().refreshRequests;
		},
		async initialize({
			projectRoot: root,
			supportsRefresh: refreshSupport,
			useWorkspace: workspace = true,
		}: InitializeClientOptions) {
			const params: InitializeParams = {
				processId: null,
				rootUri: workspace ? pathToFileURL(root).href : null,
				workspaceFolders: workspace
					? [{ name: "fixture", uri: pathToFileURL(root).href }]
					: null,
				capabilities: {
					workspace: {
						didChangeWatchedFiles: { dynamicRegistration: refreshSupport },
						diagnostics: { refreshSupport },
					},
				},
				initializationOptions: {
					zPath: workspace ? path.join(root, "unused-legacy-root") : root,
				},
			};
			const result = await withRequestTimeout(
				connection.sendRequest(InitializeRequest.type, params),
			);
			await connection.sendNotification(InitializedNotification.type, {});

			return result;
		},
		async open({
			uri,
			content,
			version = 1,
		}: {
			readonly uri: string;
			readonly content: string;
			readonly version?: number;
		}) {
			await connection.sendNotification(DidOpenTextDocumentNotification.type, {
				textDocument: {
					uri,
					version,
					languageId: "shellscript",
					text: content,
				},
			});
		},
		async edit({
			uri,
			content,
			version,
		}: {
			readonly uri: string;
			readonly content: string;
			readonly version: number;
		}) {
			await connection.sendNotification(
				DidChangeTextDocumentNotification.type,
				{
					textDocument: { uri, version },
					contentChanges: [{ text: content }],
				},
			);
		},
		async items(uri: string, character = 2): Promise<CompletionItem[]> {
			const result = await withRequestTimeout(
				connection.sendRequest(CompletionRequest.type, {
					textDocument: { uri },
					position: { line: 0, character },
				}),
			);

			return Array.isArray(result) ? result : (result?.items ?? []);
		},
		async close() {
			try {
				if (child.exitCode === null) {
					await withRequestTimeout(
						connection.sendRequest(ShutdownRequest.type),
					);
					await connection.sendNotification(ExitNotification.type);
				}

				const code = await withRequestTimeout(exited);
				const stderr = trace.read().stderr;

				expect(code, stderr).toBe(0);
				expect(stderr).toBe("");
			} finally {
				connection.dispose();

				if (child.exitCode === null) {
					child.kill("SIGKILL");
				}

				await withRequestTimeout(exited);
			}
		},
	};
}
