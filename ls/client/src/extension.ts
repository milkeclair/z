import path from "node:path";
import { type ExtensionContext, workspace } from "vscode";
import {
	DidChangeConfigurationNotification,
	LanguageClient,
	type LanguageClientOptions,
	type NodeModule,
	type ServerOptions,
	TransportKind,
} from "vscode-languageclient/node";

function createClientLifecycle() {
	const session: { client?: LanguageClient } = {};

	return {
		start(client: LanguageClient): void {
			session.client = client;
			void client.start();
		},
		stop() {
			return session.client?.stop();
		},
	};
}

const clientLifecycle = createClientLifecycle();

function createServerLaunch(serverModule: string): NodeModule {
	return {
		module: serverModule,
		transport: TransportKind.ipc,
		options: {
			cwd: path.dirname(serverModule),
			execArgv: ["--no-allocation-site-pretenuring"],
		},
	};
}

function createServerOptions(context: ExtensionContext): ServerOptions {
	const serverModule = context.asAbsolutePath(
		path.join("server", "dist", "server.js"),
	);

	return {
		run: createServerLaunch(serverModule),
		debug: createServerLaunch(serverModule),
	};
}

function readSettings() {
	const configuration = workspace.getConfiguration("z-ls");

	return {
		zPath: configuration.get<string>("zPath"),
		completion: {
			showPrivateFunctions:
				configuration.get<boolean>("completion.showPrivateFunctions") ?? false,
		},
	};
}

function createClientOptions(): LanguageClientOptions {
	return {
		documentSelector: [{ scheme: "file", language: "shellscript" }],
		synchronize: {
			fileEvents: workspace.createFileSystemWatcher("**/*.{zsh}"),
		},
		initializationOptions: readSettings(),
	};
}

function activate(context: ExtensionContext): void {
	const client = new LanguageClient(
		"z-ls",
		"z-ls",
		createServerOptions(context),
		createClientOptions(),
	);
	clientLifecycle.start(client);
	context.subscriptions.push(
		workspace.onDidChangeConfiguration((event) => {
			if (event.affectsConfiguration("z-ls")) {
				return client.sendNotification(
					DidChangeConfigurationNotification.type,
					{ settings: { "z-ls": readSettings() } },
				);
			}
		}),
	);
}

function deactivate() {
	return clientLifecycle.stop();
}

export = { activate, deactivate };
