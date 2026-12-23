import { expect } from "vitest";
import {
	DefinitionRequest,
	HoverRequest,
	SignatureHelpRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

export async function checkArgument({
	client,
	uri,
	definitionUri,
}: {
	readonly client: Pick<TestClient, "documents" | "connection">;
	readonly uri: string;
	readonly definitionUri: string;
}) {
	const argumentContent = "run_code code='greet value'\n";
	await client.documents.edit({ uri, content: argumentContent, version: 2 });
	const position = {
		line: 0,
		character: argumentContent.indexOf("greet") + 2,
	};

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(HoverRequest.type, {
				textDocument: { uri },
				position,
			}),
		),
	).toMatchObject({
		contents: { value: expect.stringContaining("Greeting") },
	});
	expect(
		await withRequestTimeout(
			client.connection.sendRequest(DefinitionRequest.type, {
				textDocument: { uri },
				position,
			}),
		),
	).toMatchObject({ uri: definitionUri });
	expect(
		await withRequestTimeout(
			client.connection.sendRequest(SignatureHelpRequest.type, {
				textDocument: { uri },
				position: {
					line: 0,
					character: argumentContent.indexOf("value") + 1,
				},
			}),
		),
	).toMatchObject({
		signatures: [{ label: "greet $1" }],
		activeParameter: 0,
	});

	return argumentContent;
}
