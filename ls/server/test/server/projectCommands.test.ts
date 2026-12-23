import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	DefinitionRequest,
	HoverRequest,
	SignatureHelpRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test(
			"一般名の呼び出し・複数行引数・正確な定義位置を実サーバーで返す",
			checkCommands,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkCommands() {
	const root = createProjectDirectory();
	const definition = path.join(root, "日本語 name.zsh");
	const definitionUri = pathToFileURL(definition).href;
	fs.writeFileSync(
		definition,
		"# Greeting\n# $1: first\n# $2: second\n  function greet { : }\n",
	);
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	const client = createLspClient();

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: false });
		await client.documents.open({
			uri: caller,
			content: 'greet "hello\nworld" ',
		});
		await checkSignature({ client, caller, definitionUri });

		await checkSeparators(client, caller);

		await client.documents.edit({
			uri: caller,
			content: 'print "$(greet x )"',
			version: 7,
		});

		expect(
			await withRequestTimeout(
				client.connection.sendRequest(SignatureHelpRequest.type, {
					textDocument: { uri: caller },
					position: { line: 0, character: 17 },
				}),
			),
		).toMatchObject({ activeParameter: 1 });
	} finally {
		await client.close();
	}
}

async function checkSignature({
	client,
	caller,
	definitionUri,
}: {
	readonly client: Pick<TestClient, "connection">;
	readonly caller: string;
	readonly definitionUri: string;
}) {
	const signature = await withRequestTimeout(
		client.connection.sendRequest(SignatureHelpRequest.type, {
			textDocument: { uri: caller },
			position: { line: 1, character: 7 },
		}),
	);

	expect(signature).toMatchObject({
		activeParameter: 1,
		signatures: [
			{
				parameters: [
					{ documentation: { value: "first" } },
					{ documentation: { value: "second" } },
				],
			},
		],
	});
	const location = await withRequestTimeout(
		client.connection.sendRequest(DefinitionRequest.type, {
			textDocument: { uri: caller },
			position: { line: 0, character: 2 },
		}),
	);

	expect(location).toEqual({
		uri: definitionUri,
		range: {
			start: { line: 3, character: 11 },
			end: { line: 3, character: 16 },
		},
	});
}

async function checkSeparators(
	client: Pick<TestClient, "documents" | "connection">,
	caller: string,
) {
	for (const [version, text] of [
		'print "greet"',
		"# greet",
		"print > greet",
		"builtin greet",
	].entries()) {
		await client.documents.edit({
			uri: caller,
			content: text,
			version: version + 2,
		});
		const character = text.indexOf("greet") + 2;

		expect(
			await withRequestTimeout(
				client.connection.sendRequest(DefinitionRequest.type, {
					textDocument: { uri: caller },
					position: { line: 0, character },
				}),
			),
		).toBeNull();
		expect(
			await withRequestTimeout(
				client.connection.sendRequest(HoverRequest.type, {
					textDocument: { uri: caller },
					position: { line: 0, character },
				}),
			),
		).toBeNull();
	}
}
