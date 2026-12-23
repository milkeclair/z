import { expect } from "vitest";
import { DefinitionRequest, HoverRequest } from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

export async function checkHover({
	client,
	uri,
	later,
	caller,
}: {
	readonly client: Pick<TestClient, "documents" | "connection">;
	readonly uri: string;
	readonly later: string;
	readonly caller: string;
}) {
	await client.documents.edit({ uri, content: "\n" + later, version: 3 });
	await client.documents.edit({
		uri: caller,
		content: "greet one\n",
		version: 2,
	});
	const params = {
		textDocument: { uri: caller },
		position: { line: 0, character: 2 },
	};

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(DefinitionRequest.type, params),
		),
	).toMatchObject({ uri, range: { start: { line: 3 } } });
	const fresh = "\n" + later.replace("Later", "Fresh");
	await client.documents.edit({ uri, content: fresh, version: 4 });

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(HoverRequest.type, params),
		),
	).toMatchObject({
		contents: { value: expect.stringContaining("Fresh docs") },
	});
	await client.documents.edit({
		uri,
		content: fresh.replace("$1: first", "$2: second"),
		version: 5,
	});

	return fresh;
}
