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
	type ProtocolConnection,
	RegistrationRequest,
	ShutdownRequest,
} from "vscode-languageserver/node";
import { createIoState } from "../../src/util/ioState";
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

function watchCapabilities(canRegister: boolean) {
	const capability: NonNullable<InitializeParams["capabilities"]["workspace"]> =
		{};
	capability.didChangeWatchedFiles = { dynamicRegistration: canRegister };
	return capability;
}

function startServer({ env, preload }: LspClientOptions) {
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
	const trace = createIoState<{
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
	return { child, trace, exited };
}

type TestServer = ReturnType<typeof startServer>;

function listen({
	connection,
	trace,
	rejectWatchRegistration,
}: {
	readonly connection: ProtocolConnection;
	readonly trace: TestServer["trace"];
	readonly rejectWatchRegistration: boolean;
}) {
	connection.onRequest(RegistrationRequest.type, (params) => {
		const methods = params.registrations.map(
			(registration) => registration.method,
		);
		trace.update((previous) => ({
			...previous,
			registrations: [...previous.registrations, ...methods],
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
}

async function initialize(
	connection: ProtocolConnection,
	{
		projectRoot: root,
		supportsRefresh: refreshSupport,
		useWorkspace = true,
	}: InitializeClientOptions,
) {
	const params = {
		processId: null,
		rootUri: useWorkspace ? pathToFileURL(root).href : null,
		workspaceFolders: useWorkspace
			? [{ name: "fixture", uri: pathToFileURL(root).href }]
			: null,
		capabilities: {
			workspace: {
				...watchCapabilities(refreshSupport),
				diagnostics: { refreshSupport },
			},
		},
		initializationOptions: {
			zPath: useWorkspace ? path.join(root, "unused-legacy-root") : root,
		},
	};
	const result = await withRequestTimeout(
		connection.sendRequest(InitializeRequest.type, params),
	);
	await connection.sendNotification(InitializedNotification.type, {});

	return result;
}

function documentCommands(connection: ProtocolConnection) {
	return {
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
	};
}

async function closeServer(
	connection: ProtocolConnection,
	{ child, trace, exited }: TestServer,
) {
	try {
		if (child.exitCode === null) {
			await withRequestTimeout(connection.sendRequest(ShutdownRequest.type));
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
}

export function createLspClient({
	env,
	rejectWatchRegistration = false,
	preload,
}: LspClientOptions = {}) {
	const server = startServer({ env, preload });
	const { child, trace } = server;
	const connection = createProtocolConnection(child.stdout, child.stdin);
	listen({ connection, trace, rejectWatchRegistration });

	return {
		connection,
		trace: trace.read,
		initialize: (options: InitializeClientOptions) =>
			initialize(connection, options),
		documents: documentCommands(connection),
		close: () => closeServer(connection, server),
	};
}

export type TestClient = ReturnType<typeof createLspClient>;
