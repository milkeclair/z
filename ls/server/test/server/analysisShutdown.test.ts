import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { createObservedClient } from "./createObservedClient";
import { createProjectDirectory } from "./createProjectDirectory";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("編集の解析をまとめる場合", () => {
		test(
			"shutdown時に保留中の解析を破棄し、タイマーを残さず終了する",
			checkShutdown,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkShutdown() {
	const root = createProjectDirectory();
	const filename = path.join(root, "definitions.zsh");
	const uri = pathToFileURL(filename).href;
	fs.writeFileSync(filename, "old() { : }\n");
	const { client, parsed } = createObservedClient(root);

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: false });
		await client.documents.open({ uri, content: "old() { : }\n" });
		await client.documents.items(uri);
		const before = parsed();
		await client.documents.edit({
			uri,
			content: "discarded_on_shutdown() { : }\n",
			version: 2,
		});
		await client.close();

		expect(parsed()).toEqual(before);
	} finally {
		await client.close();
	}
}
