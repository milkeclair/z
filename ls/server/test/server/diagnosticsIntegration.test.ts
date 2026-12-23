import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	DidChangeWatchedFilesNotification,
	DocumentDiagnosticRequest,
	FileChangeType,
	WorkspaceDiagnosticRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("診断を取得する場合", () => {
		test(
			"AST診断・環境解決・抑制・依存先変更を実サーバーで反映する",
			checkIntegration,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkIntegration() {
	const root = createProjectDirectory();
	const definition = path.join(root, "definition.zsh");
	const definitionUri = pathToFileURL(definition).href;
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	prepareShell(root, definition);
	const client = createLspClient({
		env: { ...process.env, ZDOTDIR: root },
	});
	const request = () =>
		withRequestTimeout(
			client.connection.sendRequest(DocumentDiagnosticRequest.type, {
				textDocument: { uri: caller },
			}),
		);

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: false });
		await checkChanges({ client, caller, request, definitionUri });
		await checkRemoval({ root, client, caller });
	} finally {
		await client.close();
	}
}

function prepareShell(root: string, definition: string) {
	fs.mkdirSync(path.join(root, "bin"));
	fs.writeFileSync(
		path.join(root, "bin", "fixture-protocol-command"),
		"#!/bin/sh\nexit 0\n",
		{
			mode: 0o755,
		},
	);
	fs.writeFileSync(
		path.join(root, ".zshrc"),
		[
			"path=(" + JSON.stringify(path.join(root, "bin")) + " $path)",
			"alias fixture-protocol-alias='print value'",
			"autoload -Uz fixture-protocol-autoload",
		].join("\n"),
	);
	fs.writeFileSync(
		definition,
		'# $1: first\n# $2: second\ngreet() { print "$1" "$2" }\n',
	);
}

async function checkChanges({
	client,
	caller,
	request,
	definitionUri,
}: {
	readonly client: Pick<TestClient, "documents">;
	readonly caller: string;
	readonly request: () => Promise<unknown>;
	readonly definitionUri: string;
}) {
	await client.documents.open({
		uri: caller,
		content:
			'greet "hello\nworld"\nfixture-protocol-command\nfixture-protocol-alias\nfixture-protocol-autoload\n',
	});

	expect(await request()).toMatchObject({
		kind: "full",
		items: [
			{
				code: "missing-positional-argument",
				message: "Missing required argument(s): $2",
			},
		],
	});
	await client.documents.open({
		uri: definitionUri,
		content: '# $1: first\ngreet() { print "$1" }\n',
	});

	expect(await request()).toMatchObject({ kind: "full", items: [] });
	await client.documents.edit({
		uri: caller,
		content: "greet # zls: ignore\nfixture-unresolved-command\n",
		version: 2,
	});

	expect(await request()).toMatchObject({
		items: [
			{
				code: "undefined-command",
				range: { start: { line: 1, character: 0 } },
			},
		],
	});
	await client.documents.edit({
		uri: caller,
		content: "greet # zls: ignore\n",
		version: 3,
	});

	expect(await request()).toMatchObject({ items: [] });
}

async function checkRemoval({
	root,
	client,
	caller,
}: {
	readonly root: string;
	readonly client: Pick<TestClient, "connection">;
	readonly caller: string;
}) {
	const removed = path.join(root, "removed.zsh");
	const removedUri = pathToFileURL(removed).href;
	fs.writeFileSync(removed, "fixture-unresolved-command\n");
	await client.connection.sendNotification(
		DidChangeWatchedFilesNotification.type,
		{
			changes: [{ uri: removedUri, type: FileChangeType.Created }],
		},
	);
	const workspace = await withRequestTimeout(
		client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
			previousResultIds: [],
		}),
	);

	expect(workspace.items.find((item) => item.uri === removedUri)).toMatchObject(
		{
			version: null,
			items: [{ code: "undefined-command" }],
		},
	);
	expect(workspace.items.find((item) => item.uri === caller)).toMatchObject({
		version: 3,
		items: [],
	});
	const previous = workspace.items.find((item) => item.uri === removedUri);

	if (!previous?.resultId) {
		throw new Error("workspace resultId required");
	}

	fs.unlinkSync(removed);
	await client.connection.sendNotification(
		DidChangeWatchedFilesNotification.type,
		{
			changes: [{ uri: removedUri, type: FileChangeType.Deleted }],
		},
	);
	const deleted = await withRequestTimeout(
		client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
			previousResultIds: [{ uri: removedUri, value: previous.resultId }],
		}),
	);

	expect(deleted.items.find((item) => item.uri === removedUri)).toMatchObject({
		version: null,
		items: [],
	});
}
