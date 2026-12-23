import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	CompletionResolveRequest,
	DidChangeWatchedFilesNotification,
	DidCloseTextDocumentNotification,
	DidSaveTextDocumentNotification,
	DocumentDiagnosticRequest,
	FileChangeType,
	HoverRequest,
	SignatureHelpRequest,
} from "vscode-languageserver/node";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test(
			"文書イベントを処理し、編集直後の関数・文書情報とdiskの復元を返す",
			checkEvents,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkEvents() {
	const root = createProjectDirectory();
	const definition = path.join(root, "functions.zsh");
	const definitionUri = pathToFileURL(definition).href;
	const callerUri = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(
		definition,
		'# Disk docs\n# $1: disk\nz.disk() { print "$1" }\n',
	);
	const client = createLspClient();

	try {
		const initialized = await client.initialize({
			projectRoot: root,
			supportsRefresh: true,
		});

		expect(initialized.capabilities.textDocumentSync).toMatchObject({
			save: true,
		});
		await client.documents.open({ uri: callerUri, content: "z." });

		expect(
			(await client.documents.items(callerUri)).map((item) => item.label),
		).toContain("z.disk");

		await client.documents.open({
			uri: definitionUri,
			content: '# Live docs\n# $1: unsaved\nz.live() { print "$1" }\n',
		});
		const items = await client.documents.items(callerUri);

		expect(items.map((item) => item.label)).toContain("z.live");
		expect(items.map((item) => item.label)).not.toContain("z.disk");
		const live = items.find((item) => item.label === "z.live");

		if (!live) {
			throw new Error("live completion required");
		}

		expect(live.data).toMatchObject({
			line: 3,
			args: [{ name: "unsaved", position: 1 }],
		});
		const resolved = await withRequestTimeout(
			client.connection.sendRequest(CompletionResolveRequest.type, live),
		);

		expect(resolved.documentation).toMatchObject({
			value: expect.stringContaining("Live docs"),
		});

		await client.documents.edit({
			uri: callerUri,
			content: "z.live",
			version: 2,
		});
		await client.documents.edit({
			uri: definitionUri,
			content: '# Edited docs\n# $1: edited\nz.live() { print "$1" }\n',
			version: 2,
		});
		const hovered = await withRequestTimeout(
			client.connection.sendRequest(HoverRequest.type, {
				textDocument: { uri: callerUri },
				position: { line: 0, character: 4 },
			}),
		);

		expect(hovered).toMatchObject({
			contents: { value: expect.stringContaining("Edited docs") },
		});

		await client.documents.edit({
			uri: callerUri,
			content: "z.live ",
			version: 3,
		});
		const signature = await withRequestTimeout(
			client.connection.sendRequest(SignatureHelpRequest.type, {
				textDocument: { uri: callerUri },
				position: { line: 0, character: 7 },
			}),
		);

		expect(signature).toMatchObject({
			signatures: [{ parameters: [{ documentation: { value: "edited" } }] }],
		});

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
	} finally {
		await client.close();
	}
}
