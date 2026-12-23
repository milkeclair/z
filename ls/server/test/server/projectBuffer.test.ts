import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	CompletionResolveRequest,
	DidChangeConfigurationNotification,
	HoverRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test(
			"一般名の新規buffer・workspace境界と任意capabilityのないクライアントを扱う",
			checkBuffer,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkBuffer() {
	const root = createProjectDirectory();
	const uri = pathToFileURL(path.join(root, "new.zsh")).href;
	const outside = pathToFileURL(
		path.join(path.dirname(root), "outside.zsh"),
	).href;
	const client = createLspClient();

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: false });
		await checkUnsaved({ client, uri, outside });
		await checkFullHover({ client, uri, root });
	} finally {
		await client.close();
	}
}

async function checkUnsaved({
	client,
	uri,
	outside,
}: {
	readonly client: Pick<TestClient, "documents" | "connection">;
	readonly uri: string;
	readonly outside: string;
}) {
	await client.documents.open({
		uri,
		content: "# New docs\ngreet() { : }\n",
	});
	await client.documents.open({
		uri: outside,
		content: "z.outside() { : }\n",
	});
	await client.documents.edit({
		uri,
		content: "gre\n# New docs\ngreet() { : }\n",
		version: 2,
	});
	const items = await client.documents.items(uri, "gre".length);

	expect(items.map((item) => item.label)).toEqual(["greet"]);
	expect(items[0].textEdit).toMatchObject({
		range: {
			start: { line: 0, character: 0 },
			end: { line: 0, character: 3 },
		},
		newText: "greet",
	});
	const hovered = await withRequestTimeout(
		client.connection.sendRequest(HoverRequest.type, {
			textDocument: { uri },
			position: { line: 0, character: 2 },
		}),
	);
	const resolved = await withRequestTimeout(
		client.connection.sendRequest(CompletionResolveRequest.type, items[0]),
	);

	expect(resolved.documentation).toMatchObject({
		value: expect.stringContaining("New docs"),
	});
	expect(hovered).toBeNull();
}

async function checkFullHover({
	client,
	uri,
	root,
}: {
	readonly client: TestClient;
	readonly uri: string;
	readonly root: string;
}) {
	await client.documents.edit({
		uri,
		content: "greet\n# New docs\ngreet() { : }\n",
		version: 3,
	});
	const fullHover = await withRequestTimeout(
		client.connection.sendRequest(HoverRequest.type, {
			textDocument: { uri },
			position: { line: 0, character: 2 },
		}),
	);

	expect(fullHover).toMatchObject({
		contents: { value: expect.stringContaining("New docs") },
	});
	await client.connection.sendNotification(
		DidChangeConfigurationNotification.type,
		{
			settings: {
				"z-ls": {
					zPath: path.join(root, "ignored"),
					completion: { showPrivateFunctions: true },
				},
			},
		},
	);

	expect(
		(await client.documents.items(uri, "gre".length)).map((item) => item.label),
	).toEqual(["greet"]);
	const refreshWaitMs = 650;
	await new Promise((resolve) => setTimeout(resolve, refreshWaitMs));

	expect(client.trace().registrations).toEqual([]);
	expect(client.trace().refreshRequests).toEqual([]);
}
