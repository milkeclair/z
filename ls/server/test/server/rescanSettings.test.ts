import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { DidChangeConfigurationNotification } from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { createPeriodicClient } from "./createPeriodicClient";
import { createProjectDirectory } from "./createProjectDirectory";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("定期走査と監視通知を処理する場合", () => {
		test(
			"定期走査は設定変更後のrootを参照し、project未選択なら走査を休止する",
			checkSettings,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkSettings() {
	const first = createProjectDirectory();
	const second = createProjectDirectory();
	fs.writeFileSync(path.join(first, "first.zsh"), "z.first() { : }\n");
	fs.writeFileSync(path.join(second, "second.zsh"), "z.second() { : }\n");
	const caller = pathToFileURL(path.join(first, "caller.zsh")).href;
	const { client, ticks } = createPeriodicClient(first);

	try {
		await client.initialize({
			projectRoot: first,
			supportsRefresh: false,
			useWorkspace: false,
		});
		await client.documents.open({ uri: caller, content: "z." });
		await client.documents.items(caller);
		await checkChangedRoot({ client, second, caller, ticks });
		await client.connection.sendNotification(
			DidChangeConfigurationNotification.type,
			{
				settings: { "z-ls": { zPath: "" } },
			},
		);
		await client.documents.items(caller);
		const empty = ticks();

		await expect.poll(ticks).toBeGreaterThan(empty);
		expect(await client.documents.items(caller)).toEqual([]);
	} finally {
		await client.close();
	}
}

async function checkChangedRoot({
	client,
	second,
	caller,
	ticks,
}: {
	readonly client: Pick<TestClient, "connection" | "documents">;
	readonly second: string;
	readonly caller: string;
	readonly ticks: () => number;
}) {
	await client.connection.sendNotification(
		DidChangeConfigurationNotification.type,
		{
			settings: { "z-ls": { zPath: second } },
		},
	);
	await client.documents.items(caller);
	fs.writeFileSync(path.join(second, "new.zsh"), "z.new() { : }\n");
	const before = ticks();

	await expect.poll(ticks).toBeGreaterThan(before);
	expect(
		(await client.documents.items(caller)).map((item) => item.label),
	).toEqual(["z.new", "z.second"]);
}
