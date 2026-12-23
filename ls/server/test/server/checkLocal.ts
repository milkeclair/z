import { expect } from "vitest";
import {
	CompletionRequest,
	CompletionResolveRequest,
	DefinitionRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

export async function checkLocal(
	client: Pick<TestClient, "documents" | "connection">,
	uri: string,
) {
	const localContent = "run_code code='inner() { : }; inner'\ninner\n";
	await client.documents.edit({ uri, content: localContent, version: 6 });
	const innerPosition = {
		line: 0,
		character: localContent.lastIndexOf("inner'") + 2,
	};
	const localItems = await withRequestTimeout(
		client.connection.sendRequest(CompletionRequest.type, {
			textDocument: { uri },
			position: innerPosition,
		}),
	);
	const localItem = (
		Array.isArray(localItems) ? localItems : (localItems?.items ?? [])
	).find((item) => item.label === "inner");

	if (!localItem) {
		throw new Error("inner completion required");
	}

	const resolved = await withRequestTimeout(
		client.connection.sendRequest(CompletionResolveRequest.type, localItem),
	);

	expect(resolved.detail).not.toContain("#code:");
	expect(
		await withRequestTimeout(
			client.connection.sendRequest(DefinitionRequest.type, {
				textDocument: { uri },
				position: innerPosition,
			}),
		),
	).toMatchObject({
		uri,
		range: {
			start: { line: 0, character: localContent.indexOf("inner") },
		},
	});
}
