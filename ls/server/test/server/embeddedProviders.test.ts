import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	CompletionRequest,
	SemanticTokensRequest,
} from "vscode-languageserver/node";
import { checkArgument } from "./checkArgument";
import { checkLocal } from "./checkLocal";
import { checkTokens } from "./checkTokens";
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("コード引数の編集支援を要求する場合", () => {
		test(
			"code引数内を実サーバーの補完・hover・署名・定義・色分けで編集する",
			checkProviders,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkProviders() {
	const root = createProjectDirectory();
	const definitionFile = path.join(root, "definition.zsh");
	const definitionUri = pathToFileURL(definitionFile).href;
	const uri = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(
		definitionFile,
		[
			"# $code? [code | 'noop']: commands",
			"run_code() { : }",
			"# Greeting",
			"# $1: value",
			"greet() { : }",
			"",
		].join("\n"),
	);
	const client = createLspClient();

	try {
		await checkCompletions({ client, root, uri });

		const argumentContent = await checkArgument({ client, uri, definitionUri });
		await checkTokens({ client, uri, argumentContent });

		await checkIncomplete(client, uri);

		await checkLocal(client, uri);
		await checkOuter(client, uri);
	} finally {
		await client.close();
	}
}

async function checkCompletions({
	client,
	root,
	uri,
}: {
	readonly client: Pick<TestClient, "initialize" | "documents">;
	readonly root: string;
	readonly uri: string;
}) {
	const initialized = await client.initialize({
		projectRoot: root,
		supportsRefresh: false,
	});

	expect(initialized.capabilities.semanticTokensProvider).toMatchObject({
		full: true,
		legend: {
			tokenTypes: expect.arrayContaining(["function", "variable", "keyword"]),
		},
	});
	const initialContent = "run_code code='gr'\n";
	await client.documents.open({ uri, content: initialContent });
	const items = await client.documents.items(
		uri,
		initialContent.indexOf("gr") + 2,
	);
	const item = items.find((item) => item.label === "greet");

	expect(item).toMatchObject({
		textEdit: {
			newText: "greet",
			range: {
				start: { line: 0, character: initialContent.indexOf("gr") },
				end: { line: 0, character: initialContent.indexOf("gr") + 2 },
			},
		},
	});
}

async function checkIncomplete(
	client: Pick<TestClient, "documents" | "connection">,
	uri: string,
) {
	await client.documents.edit({
		uri,
		content: "run_code code='gr",
		version: 3,
	});

	expect(
		(await client.documents.items(uri, "run_code code='gr".length)).map(
			(item) => item.label,
		),
	).toContain("greet");

	await client.documents.edit({
		uri,
		content: "run_code code=noop\n",
		version: 4,
	});

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(SemanticTokensRequest.type, {
				textDocument: { uri },
			}),
		),
	).toHaveProperty("data", []);
	await client.documents.edit({
		uri,
		content: "print 'greet'\n",
		version: 5,
	});

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(SemanticTokensRequest.type, {
				textDocument: { uri },
			}),
		),
	).toHaveProperty("data", []);
}

async function checkOuter(client: Pick<TestClient, "connection">, uri: string) {
	const outside = await withRequestTimeout(
		client.connection.sendRequest(CompletionRequest.type, {
			textDocument: { uri },
			position: { line: 1, character: 5 },
		}),
	);

	expect(
		(Array.isArray(outside) ? outside : (outside?.items ?? [])).map(
			(item) => item.label,
		),
	).not.toContain("inner");
}
