import { expect } from "vitest";
import {
	DocumentDiagnosticRequest,
	SignatureHelpRequest,
	WorkspaceDiagnosticRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

export async function checkDiagnostics({
	client,
	caller,
	fresh,
	uri,
}: {
	readonly client: Pick<TestClient, "connection" | "documents">;
	readonly caller: string;
	readonly fresh: string;
	readonly uri: string;
}) {
	expect(
		await withRequestTimeout(
			client.connection.sendRequest(DocumentDiagnosticRequest.type, {
				textDocument: { uri: caller },
			}),
		),
	).toMatchObject({
		items: [
			{
				code: "missing-positional-argument",
				message: "Missing required argument(s): $2",
			},
		],
	});
	const newest = fresh.replace("$1: first", "$1: newest");
	await client.documents.edit({ uri, content: newest, version: 6 });
	await client.documents.edit({ uri: caller, content: "greet ", version: 3 });

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(SignatureHelpRequest.type, {
				textDocument: { uri: caller },
				position: { line: 0, character: 6 },
			}),
		),
	).toMatchObject({
		signatures: [{ parameters: [{ documentation: { value: "newest" } }] }],
	});
	await client.documents.edit({
		uri,
		content: newest + "fixture_debounce_never_defined\n",
		version: 7,
	});
	const workspace = await withRequestTimeout(
		client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
			previousResultIds: [],
		}),
	);

	expect(workspace.items.find((item) => item.uri === uri)).toMatchObject({
		version: 7,
		items: [{ code: "empty-line" }, { code: "undefined-command" }],
	});
}
