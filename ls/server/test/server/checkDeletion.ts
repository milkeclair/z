import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect } from "vitest";
import {
	DidChangeWatchedFilesNotification,
	DocumentDiagnosticRequest,
	FileChangeType,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

export async function checkDeletion({
	extra,
	root,
	client,
	callerUri,
}: {
	readonly extra: string;
	readonly root: string;
	readonly client: TestClient;
	readonly callerUri: string;
}) {
	fs.unlinkSync(extra);
	const watched = path.join(root, "watched.zsh");
	fs.writeFileSync(watched, "z.watched() { : }\n");
	await client.connection.sendNotification(
		DidChangeWatchedFilesNotification.type,
		{
			changes: [
				{ uri: pathToFileURL(extra).href, type: FileChangeType.Deleted },
				{
					uri: pathToFileURL(watched).href,
					type: FileChangeType.Created,
				},
			],
		},
	);

	expect(
		(await client.documents.items(callerUri)).map((item) => item.label),
	).toEqual(["z.saved", "z.watched"]);
	const diagnostic = await withRequestTimeout(
		client.connection.sendRequest(DocumentDiagnosticRequest.type, {
			textDocument: { uri: callerUri },
		}),
	);

	expect(diagnostic).toMatchObject({
		kind: "full",
		items: expect.any(Array),
	});
	await expect
		.poll(() => client.trace().refreshRequests.length)
		.toBeGreaterThan(0);
	expect(client.trace().registrations).toEqual([
		"workspace/didChangeWatchedFiles",
	]);
}
