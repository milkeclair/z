import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	DidChangeWatchedFilesNotification,
	DidCloseTextDocumentNotification,
	DidSaveTextDocumentNotification,
	FileChangeType,
} from "vscode-languageserver/node";
import { checkDiagnostics } from "./checkDiagnostics";
import { checkHover } from "./checkHover";
import { checkResolution } from "./checkResolution";
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";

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
