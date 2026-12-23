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
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test(
			"watcher利用時は編集で未知のdiskを走査せず、通知・save・closeで対象だけ反映する",
			checkWatcher,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkWatcher() {
	const root = createProjectDirectory();
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	const definition = path.join(root, "a.zsh");
	const uri = pathToFileURL(definition).href;
	const client = createLspClient();

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: true });
		await checkCreation({ client, caller, definition, uri });
		await checkBuffer({ client, uri, caller, definition });
		await checkDeletion({ definition, client, uri, caller });
	} finally {
		await client.close();
	}
}

async function checkCreation({
	client,
	caller,
	definition,
	uri,
}: {
	readonly client: TestClient;
	readonly caller: string;
	readonly definition: string;
	readonly uri: string;
}) {
	await client.documents.open({ uri: caller, content: "z." });
	await client.documents.items(caller);

	// 登録後の更新を確認し、差分更新の経路に入ったことを確かめる。
	await expect
		.poll(() => client.trace().refreshRequests.length)
		.toBeGreaterThan(0);
	fs.writeFileSync(definition, "z.disk() { : }\n");
	await client.documents.edit({ uri: caller, content: "z.d", version: 2 });

	expect(await client.documents.items(caller, "z.d".length)).toEqual([]);
	await client.connection.sendNotification(
		DidChangeWatchedFilesNotification.type,
		{
			changes: [{ uri, type: FileChangeType.Created }],
		},
	);

	expect(
		(await client.documents.items(caller, "z.d".length)).map(
			(item) => item.label,
		),
	).toEqual(["z.disk"]);
}

async function checkBuffer({
	client,
	uri,
	caller,
	definition,
}: {
	readonly client: Pick<TestClient, "documents" | "connection">;
	readonly uri: string;
	readonly caller: string;
	readonly definition: string;
}) {
	await client.documents.open({ uri, content: "z.live() { : }\n" });
	await client.documents.edit({ uri: caller, content: "z.", version: 3 });

	expect(
		(await client.documents.items(caller)).map((item) => item.label),
	).toEqual(["z.live"]);
	fs.writeFileSync(definition, "z.saved() { : }\n");
	await client.connection.sendNotification(
		DidSaveTextDocumentNotification.type,
		{
			textDocument: { uri },
		},
	);

	expect(
		(await client.documents.items(caller)).map((item) => item.label),
	).toEqual(["z.live"]);
}

async function checkDeletion({
	definition,
	client,
	uri,
	caller,
}: {
	readonly definition: string;
	readonly client: Pick<TestClient, "connection" | "documents">;
	readonly uri: string;
	readonly caller: string;
}) {
	fs.unlinkSync(definition);
	await client.connection.sendNotification(
		DidChangeWatchedFilesNotification.type,
		{
			changes: [
				{ uri, type: FileChangeType.Deleted },
				{ uri: "untitled:ignored.zsh", type: FileChangeType.Created },
			],
		},
	);

	expect(
		(await client.documents.items(caller)).map((item) => item.label),
	).toEqual(["z.live"]);
	await client.connection.sendNotification(
		DidCloseTextDocumentNotification.type,
		{
			textDocument: { uri },
		},
	);

	expect(await client.documents.items(caller)).toEqual([]);
}
