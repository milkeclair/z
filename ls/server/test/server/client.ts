import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach } from "vitest";
import {
	createProtocolConnection,
	InitializedNotification,
	type InitializeParams,
	InitializeRequest,
	type ProtocolConnection,
	RegistrationRequest,
} from "vscode-languageserver/node";
import { createIoState } from "../../src/util/ioState";
import { closeServer } from "./closeServer";
import { documentCommands } from "./documentCommands";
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

export type TestServer = ReturnType<typeof startServer>;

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
