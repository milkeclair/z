import { expect } from "vitest";
import { CompletionResolveRequest } from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

type ResolutionRequest = {
	readonly client: TestClient;
	readonly root: string;
	readonly uri: string;
	readonly initial: string;
	readonly caller: string;
};

export async function checkResolution({
	client,
	root,
	uri,
	initial,
	caller,
}: ResolutionRequest) {
	await client.initialize({ projectRoot: root, supportsRefresh: true });
	await client.documents.open({ uri, content: initial });
	await client.documents.open({ uri: caller, content: "gre" });
	const completion = (await client.documents.items(caller, "gre".length)).find(
		(item) => item.label === "greet",
	);

	if (!completion) {
		throw new Error("greet completion required");
	}

	const later = initial.replace("First", "Later");
	await client.documents.edit({ uri, content: later, version: 2 });

	expect(
		await withRequestTimeout(
			client.connection.sendRequest(CompletionResolveRequest.type, completion),
		),
	).toMatchObject({
		documentation: { value: expect.stringContaining("Later docs") },
	});

	return later;
}
