import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { numberRange } from "../../src/util/numberRange";
import { createObservedClient } from "./createObservedClient";
import { createProjectDirectory } from "./createProjectDirectory";

const LAST_VERSION = 101;
const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("編集の解析をまとめる場合", () => {
		test(
			"連続編集を最新内容の一回の解析へまとめ、補完要求では待機せず反映する",
			checkChanges,
			TEST_TIMEOUT_MS,
		);
		test(
			"要求がなくても待機後に最新bufferを解析する",
			checkDelayed,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkChanges() {
	const root = createProjectDirectory();
	const filename = path.join(root, "definitions.zsh");
	const uri = pathToFileURL(filename).href;
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(filename, "greet_old() { : }\n");
	const { client, parsed } = createObservedClient(root);

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: true });
		await client.documents.open({ uri, content: "greet_old() { : }\n" });
		await client.documents.open({ uri: caller, content: "greet_" });
		await client.documents.items(caller, "greet_".length);
		const before = parsed();

		for (const version of numberRange({ start: 2, end: LAST_VERSION + 1 })) {
			await client.documents.edit({
				uri,
				content: "# Version " + version + "\ngreet_final() { : }\n",
				version,
			});
		}

		expect(
			(await client.documents.items(caller, "greet_".length)).map(
				(item) => item.label,
			),
		).toEqual(["greet_final"]);
		const additions = parsed().slice(before.length);

		expect(
			additions.filter((record) => record.includes("greet_final")),
		).toHaveLength(1);
		expect(additions).toEqual([expect.stringContaining("Version 101")]);
	} finally {
		await client.close();
	}
}

async function checkDelayed() {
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

		for (const version of numberRange({ start: 2, end: LAST_VERSION + 1 })) {
			await client.documents.edit({
				uri,
				content: "# Version " + version + "\nquiet_latest() { : }\n",
				version,
			});
		}

		await expect
			.poll(
				() =>
					parsed()
						.slice(before.length)
						.filter((record) => record.includes("quiet_latest")).length,
			)
			.toBe(1);

		expect(parsed()).toContainEqual(expect.stringContaining("Version 101"));
	} finally {
		await client.close();
	}
}
