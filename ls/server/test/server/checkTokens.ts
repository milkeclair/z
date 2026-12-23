import { expect } from "vitest";
import {
	HoverRequest,
	SemanticTokensRequest,
} from "vscode-languageserver/node";
import type { TestClient } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

export async function checkTokens({
	client,
	uri,
	argumentContent,
}: {
	readonly client: Pick<TestClient, "connection">;
	readonly uri: string;
	readonly argumentContent: string;
}) {
	expect(
		await withRequestTimeout(
			client.connection.sendRequest(HoverRequest.type, {
				textDocument: { uri },
				position: {
					line: 0,
					character: argumentContent.indexOf("code=") + 1,
				},
			}),
		),
	).toMatchObject({
		contents: { value: expect.stringContaining("[code | 'noop']") },
	});
	const colors = await withRequestTimeout(
		client.connection.sendRequest(SemanticTokensRequest.type, {
			textDocument: { uri },
		}),
	);

	expect(colors?.data.length).toBeGreaterThan(0);
}
