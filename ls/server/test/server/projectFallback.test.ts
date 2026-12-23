import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test(
			"watcher未対応なら文書編集時に全走査する",
			checkFallback,
			TEST_TIMEOUT_MS,
		);
		test(
			"watcher登録を拒否されたら文書編集時に全走査する",
			checkRegistration,
			TEST_TIMEOUT_MS,
		);
		test(
			"workspaceがなければ文書編集時に全走査する",
			checkRoots,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkFallback() {
	const root = createProjectDirectory();
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	const client = createLspClient({ rejectWatchRegistration: false });

	try {
		await client.initialize({
			projectRoot: root,
			supportsRefresh: false,
			useWorkspace: true,
		});
		await client.documents.open({ uri: caller, content: "gre" });
		await client.documents.items(caller, "gre".length);
		fs.writeFileSync(path.join(root, "added.zsh"), "greet() { : }\n");
		await client.documents.edit({ uri: caller, content: "gree", version: 2 });

		expect(
			(await client.documents.items(caller, "gree".length)).map(
				(item) => item.label,
			),
		).toEqual(["greet"]);
		fs.unlinkSync(path.join(root, "added.zsh"));
		await client.documents.edit({ uri: caller, content: "gre", version: 3 });

		expect(await client.documents.items(caller, "gre".length)).toEqual([]);
		expect(client.trace().registrations).toEqual([]);
	} finally {
		await client.close();
	}
}

async function checkRegistration() {
	const root = createProjectDirectory();
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	const client = createLspClient({ rejectWatchRegistration: true });

	try {
		await client.initialize({
			projectRoot: root,
			supportsRefresh: true,
			useWorkspace: true,
		});
		await client.documents.open({ uri: caller, content: "gre" });
		await client.documents.items(caller, "gre".length);
		fs.writeFileSync(path.join(root, "added.zsh"), "greet() { : }\n");
		await client.documents.edit({ uri: caller, content: "gree", version: 2 });

		expect(
			(await client.documents.items(caller, "gree".length)).map(
				(item) => item.label,
			),
		).toEqual(["greet"]);
		fs.unlinkSync(path.join(root, "added.zsh"));
		await client.documents.edit({ uri: caller, content: "gre", version: 3 });

		expect(await client.documents.items(caller, "gre".length)).toEqual([]);
		expect(client.trace().registrations).toEqual([
			"workspace/didChangeWatchedFiles",
		]);
	} finally {
		await client.close();
	}
}

async function checkRoots() {
	const root = createProjectDirectory();
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	const client = createLspClient({ rejectWatchRegistration: false });

	try {
		await client.initialize({
			projectRoot: root,
			supportsRefresh: true,
			useWorkspace: false,
		});
		await client.documents.open({ uri: caller, content: "gre" });
		await client.documents.items(caller, "gre".length);
		fs.writeFileSync(path.join(root, "added.zsh"), "greet() { : }\n");
		await client.documents.edit({ uri: caller, content: "gree", version: 2 });

		expect(
			(await client.documents.items(caller, "gree".length)).map(
				(item) => item.label,
			),
		).toEqual(["greet"]);
		fs.unlinkSync(path.join(root, "added.zsh"));
		await client.documents.edit({ uri: caller, content: "gre", version: 3 });

		expect(await client.documents.items(caller, "gre".length)).toEqual([]);
		expect(client.trace().registrations).toEqual([
			"workspace/didChangeWatchedFiles",
		]);
	} finally {
		await client.close();
	}
}
