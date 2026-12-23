import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	DidCloseTextDocumentNotification,
	WorkspaceDiagnosticRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { createPeriodicClient } from "./createPeriodicClient";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("定期走査と監視通知を処理する場合", () => {
		test(
			"定期走査で通知されなかったdiskの追加・変更・削除・renameと診断を同期する",
			checkMissed,
			TEST_TIMEOUT_MS,
		);
		test(
			"定期走査中も未保存bufferを優先し、closeで更新後のdiskへ戻す",
			checkUnsaved,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkMissed() {
	const root = createProjectDirectory();
	const first = path.join(root, "first.zsh");
	const added = path.join(root, "added.zsh");
	const renamed = path.join(root, "renamed.zsh");
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(first, "z.original() { : }\n");
	const { client, ticks } = createPeriodicClient(root);

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: true });
		await client.documents.open({ uri: caller, content: "z." });
		await client.documents.items(caller);

		await expect.poll(ticks, { timeout: 1500 }).toBeGreaterThan(0);
		fs.writeFileSync(first, "z.changed() { : }\n");
		fs.writeFileSync(added, "z.added() { : }\nfixture_periodic_unknown\n");
		const before = ticks();

		await expect.poll(ticks).toBeGreaterThan(before);
		expect(
			(await client.documents.items(caller)).map((item) => item.label),
		).toEqual(["z.added", "z.changed"]);
		await checkRename({
			paths: { added, renamed, first },
			ticks,
			client,
			caller,
		});
	} finally {
		await client.close();
	}
}

async function checkUnsaved() {
	const root = createProjectDirectory();
	const filename = path.join(root, "definition.zsh");
	const uri = pathToFileURL(filename).href;
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(filename, "z.disk() { : }\n");
	const { client, ticks } = createPeriodicClient(root);

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: true });
		await client.documents.open({
			uri,
			content: "# Unsaved docs\nz.live() { : }\n",
		});
		await client.documents.open({ uri: caller, content: "z." });
		await client.documents.items(caller);
		fs.writeFileSync(filename, "z.saved() { : }\n");
		const before = ticks();

		await expect.poll(ticks).toBeGreaterThan(before);
		expect(
			(await client.documents.items(caller)).map((item) => item.label),
		).toEqual(["z.live"]);
		await client.connection.sendNotification(
			DidCloseTextDocumentNotification.type,
			{
				textDocument: { uri },
			},
		);

		expect(
			(await client.documents.items(caller)).map((item) => item.label),
		).toEqual(["z.saved"]);
	} finally {
		await client.close();
	}
}

type RenameRequest = {
	readonly paths: {
		readonly added: string;
		readonly renamed: string;
		readonly first: string;
	};
	readonly ticks: () => number;
	readonly client: Pick<TestClient, "documents" | "connection">;
	readonly caller: string;
};

async function checkRename({
	paths: { added, renamed, first },
	ticks,
	client,
	caller,
}: RenameRequest) {
	fs.renameSync(added, renamed);
	fs.unlinkSync(first);
	const moved = ticks();

	await expect.poll(ticks).toBeGreaterThan(moved);
	expect(
		(await client.documents.items(caller)).map((item) => item.label),
	).toEqual(["z.added"]);
	const workspace = await withRequestTimeout(
		client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
			previousResultIds: [],
		}),
	);

	expect(
		workspace.items.find((item) => item.uri === pathToFileURL(renamed).href),
	).toMatchObject({
		version: null,
		items: [{ code: "undefined-command" }],
	});
	expect(
		workspace.items.some((item) => item.uri === pathToFileURL(first).href),
	).toBe(false);
}
