import {
	type CompletionItem,
	CompletionRequest,
	DidChangeTextDocumentNotification,
	DidOpenTextDocumentNotification,
	type ProtocolConnection,
} from "vscode-languageserver/node";
import { withRequestTimeout } from "./withRequestTimeout";

export function documentCommands(connection: ProtocolConnection) {
	return {
		async open({
			uri,
			content,
			version = 1,
		}: {
			readonly uri: string;
			readonly content: string;
			readonly version?: number;
		}) {
			await connection.sendNotification(DidOpenTextDocumentNotification.type, {
				textDocument: {
					uri,
					version,
					languageId: "shellscript",
					text: content,
				},
			});
		},
		async edit({
			uri,
			content,
			version,
		}: {
			readonly uri: string;
			readonly content: string;
			readonly version: number;
		}) {
			await connection.sendNotification(
				DidChangeTextDocumentNotification.type,
				{
					textDocument: { uri, version },
					contentChanges: [{ text: content }],
				},
			);
		},
		async items(uri: string, character = 2): Promise<CompletionItem[]> {
			const result = await withRequestTimeout(
				connection.sendRequest(CompletionRequest.type, {
					textDocument: { uri },
					position: { line: 0, character },
				}),
			);

			return Array.isArray(result) ? result : (result?.items ?? []);
		},
	};
}
