import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	DocumentDiagnosticRequest,
	HoverRequest,
	SignatureHelpRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("診断を取得する場合", () => {
		test(
			"引用した名前付き引数の診断・署名・hoverを実サーバーで返す",
			checkNamed,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkNamed() {
	const root = createProjectDirectory();
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(
		path.join(root, "definition.zsh"),
		[
			"# $1: first",
			"# $message: error message",
			'z.t._log.failure.handle() { print "$1" "$message" }',
			"",
		].join("\n"),
	);
	const client = createLspClient();
	const source =
		'z.t._log.failure.handle "message=failed: expected [ $expect_display ] but got [ $actual_display ]" first\n';
	const request = () =>
		withRequestTimeout(
			client.connection.sendRequest(DocumentDiagnosticRequest.type, {
				textDocument: { uri: caller },
			}),
		);

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: false });
		await client.documents.open({ uri: caller, content: source });

		expect(await request()).toMatchObject({ kind: "full", items: [] });
		await checkArgumentHelp({ source, client, caller });
		await client.documents.edit({
			uri: caller,
			content: "z.t._log.failure.handle first\n",
			version: 2,
		});

		expect(await request()).toMatchObject({
			kind: "full",
			items: [
				{
					code: "missing-named-argument",
					message: "Missing required named argument: message",
				},
			],
		});
	} finally {
		await client.close();
	}
}

async function checkArgumentHelp({
	source,
	client,
	caller,
}: {
	readonly source: string;
	readonly client: Pick<TestClient, "connection">;
	readonly caller: string;
}) {
	const position = { line: 0, character: source.indexOf("expected") };

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(SignatureHelpRequest.type, {
				textDocument: { uri: caller },
				position,
			}),
		),
	).toMatchObject({
		activeParameter: 1,
		signatures: [{ activeParameter: 1 }],
	});
	expect(
		await withRequestTimeout(
			client.connection.sendRequest(HoverRequest.type, {
				textDocument: { uri: caller },
				position,
			}),
		),
	).toMatchObject({
		contents: { value: expect.stringContaining("error message") },
	});
}
