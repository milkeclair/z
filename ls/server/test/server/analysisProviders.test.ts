import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	CompletionResolveRequest,
	DefinitionRequest,
	DidChangeWatchedFilesNotification,
	DidCloseTextDocumentNotification,
	DidSaveTextDocumentNotification,
	DocumentDiagnosticRequest,
	FileChangeType,
	HoverRequest,
	SignatureHelpRequest,
	WorkspaceDiagnosticRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("編集の解析をまとめる場合", () => {
		test(
			"各providerは保留中の編集を反映し、save/closeは複数のdisk通知も引き継ぐ",
			checkProviders,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkProviders() {
	const root = createProjectDirectory();
	const filename = path.join(root, "definitions.zsh");
	const uri = pathToFileURL(filename).href;
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	const initial = '# First docs\n# $1: first\ngreet() { print "$1" }\n';
	fs.writeFileSync(filename, initial);
	const client = createLspClient();

	try {
		const later = await checkResolution({ client, root, uri, initial, caller });
		const fresh = await checkHover({ client, uri, later, caller });

		await checkDiagnostics({ client, caller, fresh, uri });

		await checkWatcher({ root, client, uri, caller });
		await checkDisk({ client, uri, filename, caller });
	} finally {
		await client.close();
	}
}

async function checkResolution({
	client,
	root,
	uri,
	initial,
	caller,
}: {
	readonly client: TestClient;
	readonly root: string;
	readonly uri: string;
	readonly initial: string;
	readonly caller: string;
}) {
	await client.initialize({ projectRoot: root, supportsRefresh: true });
	await client.documents.open({ uri, content: initial });
	await client.documents.open({ uri: caller, content: "gre" });
	const completion = (await client.documents.items(caller, "gre".length)).find(
		(item) => item.label === "greet",
	);

	if (!completion) {
		throw new Error("greet completion required");
	}

	const later = initial.replace("First", "Later");
	await client.documents.edit({ uri, content: later, version: 2 });

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(CompletionResolveRequest.type, completion),
		),
	).toMatchObject({
		documentation: { value: expect.stringContaining("Later docs") },
	});
	return later;
}

async function checkHover({
	client,
	uri,
	later,
	caller,
}: {
	readonly client: Pick<TestClient, "documents" | "connection">;
	readonly uri: string;
	readonly later: string;
	readonly caller: string;
}) {
	await client.documents.edit({ uri, content: "\n" + later, version: 3 });
	await client.documents.edit({
		uri: caller,
		content: "greet one\n",
		version: 2,
	});
	const params = {
		textDocument: { uri: caller },
		position: { line: 0, character: 2 },
	};

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(DefinitionRequest.type, params),
		),
	).toMatchObject({ uri, range: { start: { line: 3 } } });
	const fresh = "\n" + later.replace("Later", "Fresh");
	await client.documents.edit({ uri, content: fresh, version: 4 });

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(HoverRequest.type, params),
		),
	).toMatchObject({
		contents: { value: expect.stringContaining("Fresh docs") },
	});
	await client.documents.edit({
		uri,
		content: fresh.replace("$1: first", "$2: second"),
		version: 5,
	});
	return fresh;
}

async function checkDiagnostics({
	client,
	caller,
	fresh,
	uri,
}: {
	readonly client: Pick<TestClient, "connection" | "documents">;
	readonly caller: string;
	readonly fresh: string;
	readonly uri: string;
}) {
	expect(
		await withRequestTimeout(
			client.connection.sendRequest(DocumentDiagnosticRequest.type, {
				textDocument: { uri: caller },
			}),
		),
	).toMatchObject({
		items: [
			{
				code: "missing-positional-argument",
				message: "Missing required argument(s): $2",
			},
		],
	});
	const newest = fresh.replace("$1: first", "$1: newest");
	await client.documents.edit({ uri, content: newest, version: 6 });
	await client.documents.edit({ uri: caller, content: "greet ", version: 3 });

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(SignatureHelpRequest.type, {
				textDocument: { uri: caller },
				position: { line: 0, character: 6 },
			}),
		),
	).toMatchObject({
		signatures: [{ parameters: [{ documentation: { value: "newest" } }] }],
	});
	await client.documents.edit({
		uri,
		content: newest + "fixture_debounce_never_defined\n",
		version: 7,
	});
	const workspace = await withRequestTimeout(
		client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
			previousResultIds: [],
		}),
	);

	expect(workspace.items.find((item) => item.uri === uri)).toMatchObject({
		version: 7,
		items: [{ code: "empty-line" }, { code: "undefined-command" }],
	});
}

async function checkWatcher({
	root,
	client,
	uri,
	caller,
}: {
	readonly root: string;
	readonly client: Pick<TestClient, "connection" | "documents">;
	readonly uri: string;
	readonly caller: string;
}) {
	const watched = path.join(root, "watched.zsh");
	fs.writeFileSync(watched, "watch_merged() { : }\n");
	await client.connection.sendNotification(
		DidChangeWatchedFilesNotification.type,
		{
			changes: [
				{
					uri: pathToFileURL(watched).href,
					type: FileChangeType.Created,
				},
			],
		},
	);
	await client.documents.edit({
		uri,
		content: "greet_live() { : }\n",
		version: 8,
	});
	await client.connection.sendNotification(
		DidSaveTextDocumentNotification.type,
		{
			textDocument: { uri },
		},
	);
	await client.documents.edit({ uri: caller, content: "watch_", version: 4 });

	expect(
		(await client.documents.items(caller, "greet_".length)).map(
			(item) => item.label,
		),
	).toEqual(["watch_merged"]);
}

async function checkDisk({
	client,
	uri,
	filename,
	caller,
}: {
	readonly client: Pick<TestClient, "documents" | "connection">;
	readonly uri: string;
	readonly filename: string;
	readonly caller: string;
}) {
	await client.documents.edit({
		uri,
		content: "greet_pending() { : }\n",
		version: 9,
	});
	fs.writeFileSync(filename, "greet_disk() { : }\n");
	await client.connection.sendNotification(
		DidCloseTextDocumentNotification.type,
		{
			textDocument: { uri },
		},
	);
	await client.documents.edit({ uri: caller, content: "greet_", version: 5 });

	expect(
		(await client.documents.items(caller, "greet_".length)).map(
			(item) => item.label,
		),
	).toEqual(["greet_disk"]);
}
