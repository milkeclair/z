import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expect } from "vitest";
import {
	CompletionResolveRequest,
	DidChangeWatchedFilesNotification,
	DidCloseTextDocumentNotification,
	DidSaveTextDocumentNotification,
	FileChangeType,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

type StaleRequest = {
	readonly root: string;

	readonly client: Pick<TestClient, "connection" | "documents">;
	readonly definitionUri: string;
	readonly callerUri: string;
	readonly live: import("vscode-languageserver/node").CompletionItem;
};

export async function checkStale({
	root,
	client,
	definitionUri,
	callerUri,
	live,
}: StaleRequest) {
	const definition = fileURLToPath(definitionUri);
	const extra = path.join(root, "extra.zsh");
	fs.writeFileSync(extra, "z.extra() { : }\n");
	fs.writeFileSync(definition, "z.saved() { : }\n");
	await client.connection.sendNotification(
		DidSaveTextDocumentNotification.type,
		{
			textDocument: { uri: definitionUri },
		},
	);
	await client.connection.sendNotification(
		DidChangeWatchedFilesNotification.type,
		{
			changes: [
				{ uri: pathToFileURL(extra).href, type: FileChangeType.Created },
			],
		},
	);
	await client.documents.edit({ uri: callerUri, content: "z.", version: 4 });

	expect(
		(await client.documents.items(callerUri)).map((item) => item.label),
	).toEqual(["z.extra", "z.live"]);

	await client.connection.sendNotification(
		DidCloseTextDocumentNotification.type,
		{
			textDocument: { uri: definitionUri },
		},
	);

	expect(
		(await client.documents.items(callerUri)).map((item) => item.label),
	).toEqual(["z.extra", "z.saved"]);
	const stale = await withRequestTimeout(
		client.connection.sendRequest(CompletionResolveRequest.type, live),
	);

	expect(stale.documentation).toBeUndefined();

	return extra;
}
