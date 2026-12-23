import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { DidChangeConfigurationNotification } from "vscode-languageserver/node";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test(
			"workspaceのない接続は設定変更で解析対象を切り替える",
			checkSettings,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkSettings() {
	const first = createProjectDirectory();
	const second = createProjectDirectory();
	fs.writeFileSync(path.join(first, "functions.zsh"), "z.first() { : }\n");
	fs.writeFileSync(path.join(second, "functions.zsh"), "z.second() { : }\n");
	const uri = pathToFileURL(path.join(first, "caller.zsh")).href;
	const client = createLspClient();

	try {
		await client.initialize({
			projectRoot: first,
			supportsRefresh: false,
			useWorkspace: false,
		});
		await client.documents.open({ uri, content: "z." });

		expect(
			(await client.documents.items(uri)).map((item) => item.label),
		).toEqual(["z.first"]);
		await client.connection.sendNotification(
			DidChangeConfigurationNotification.type,
			{
				settings: { "z-ls": { zPath: second } },
			},
		);

		expect(
			(await client.documents.items(uri)).map((item) => item.label),
		).toEqual(["z.second"]);
		await client.connection.sendNotification(
			DidChangeConfigurationNotification.type,
			{
				settings: { "z-ls": { zPath: "" } },
			},
		);

		expect(await client.documents.items(uri)).toEqual([]);
	} finally {
		await client.close();
	}
}
