import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	CompletionResolveRequest,
	DefinitionRequest,
	DidChangeWatchedFilesNotification,
	DidCloseTextDocumentNotification,
	DidSaveTextDocumentNotification,
	DocumentDiagnosticRequest,
	FileChangeType,
	HoverRequest,
	SignatureHelpRequest,
	WorkspaceDiagnosticRequest,
} from "vscode-languageserver/node";
import { numberRange } from "../../src/util/numberRange";
import { createLspClient } from "./client";
import { createObservedClient } from "./createObservedClient";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("編集の解析をまとめる場合", analysisCases);
});

function analysisCases() {
	test(
		"連続編集を最新内容の一回の解析へまとめ、補完要求では待機せず反映する",
		async () => {
			const root = createProjectDirectory();
			const filename = path.join(root, "definitions.zsh");
			const uri = pathToFileURL(filename).href;
			const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
			fs.writeFileSync(filename, "greet_old() { : }\n");
			const { client, parsed } = createObservedClient(root);

			try {
				await client.initialize({ projectRoot: root, supportsRefresh: true });
				await client.open({ uri, content: "greet_old() { : }\n" });
				await client.open({ uri: caller, content: "greet_" });
				await client.items(caller, 6);
				const before = parsed();

				for (const version of numberRange({ start: 2, end: 101 + 1 })) {
					await client.edit({
						uri,
						content: "# Version " + version + "\ngreet_final() { : }\n",
						version,
					});
				}

				expect(
					(await client.items(caller, 6)).map((item) => item.label),
				).toEqual(["greet_final"]);
				const additions = parsed().slice(before.length);

				expect(
					additions.filter((record) => record.includes("greet_final")),
				).toHaveLength(1);
				expect(additions).toEqual([expect.stringContaining("Version 101")]);
			} finally {
				await client.close();
			}
		},
		TEST_TIMEOUT_MS,
	);

	test(
		"要求がなくても待機後に最新bufferを解析する",
		async () => {
			const root = createProjectDirectory();
			const filename = path.join(root, "definitions.zsh");
			const uri = pathToFileURL(filename).href;
			fs.writeFileSync(filename, "old() { : }\n");
			const { client, parsed } = createObservedClient(root);

			try {
				await client.initialize({ projectRoot: root, supportsRefresh: false });
				await client.open({ uri, content: "old() { : }\n" });
				await client.items(uri);
				const before = parsed();

				for (const version of numberRange({ start: 2, end: 101 + 1 })) {
					await client.edit({
						uri,
						content: "# Version " + version + "\nquiet_latest() { : }\n",
						version,
					});
				}

				await expect
					.poll(
						() =>
							parsed()
								.slice(before.length)
								.filter((record) => record.includes("quiet_latest")).length,
					)
					.toBe(1);

				expect(parsed()).toContainEqual(expect.stringContaining("Version 101"));
			} finally {
				await client.close();
			}
		},
		TEST_TIMEOUT_MS,
	);

	test(
		"各providerは保留中の編集を反映し、save/closeは複数のdisk通知も引き継ぐ",
		async () => {
			const root = createProjectDirectory();
			const filename = path.join(root, "definitions.zsh");
			const uri = pathToFileURL(filename).href;
			const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
			const initial = '# First docs\n# $1: first\ngreet() { print "$1" }\n';
			fs.writeFileSync(filename, initial);
			const client = createLspClient();

			try {
				await client.initialize({ projectRoot: root, supportsRefresh: true });
				await client.open({ uri, content: initial });
				await client.open({ uri: caller, content: "gre" });
				const completion = (await client.items(caller, 3)).find(
					(item) => item.label === "greet",
				);

				if (!completion) {
					throw new Error("greet completion required");
				}

				const later = initial.replace("First", "Later");
				await client.edit({ uri, content: later, version: 2 });

				expect(
					await withRequestTimeout(
						client.connection.sendRequest(
							CompletionResolveRequest.type,
							completion,
						),
					),
				).toMatchObject({
					documentation: { value: expect.stringContaining("Later docs") },
				});
				await client.edit({ uri, content: "\n" + later, version: 3 });
				await client.edit({ uri: caller, content: "greet one\n", version: 2 });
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
				await client.edit({ uri, content: fresh, version: 4 });

				expect(
					await withRequestTimeout(
						client.connection.sendRequest(HoverRequest.type, params),
					),
				).toMatchObject({
					contents: { value: expect.stringContaining("Fresh docs") },
				});
				await client.edit({
					uri,
					content: fresh.replace("$1: first", "$2: second"),
					version: 5,
				});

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
				await client.edit({ uri, content: newest, version: 6 });
				await client.edit({ uri: caller, content: "greet ", version: 3 });

				expect(
					await withRequestTimeout(
						client.connection.sendRequest(SignatureHelpRequest.type, {
							textDocument: { uri: caller },
							position: { line: 0, character: 6 },
						}),
					),
				).toMatchObject({
					signatures: [
						{ parameters: [{ documentation: { value: "newest" } }] },
					],
				});
				await client.edit({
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

				const watched = path.join(root, "watched.zsh");
				fs.writeFileSync(watched, "watch_merged() { : }\n");
				await client.connection.sendNotification(
					DidChangeWatchedFilesNotification.type,
					{
						changes: [
							{
								uri: pathToFileURL(watched).href,
								type: FileChangeType.Created,
							},
						],
					},
				);
				await client.edit({ uri, content: "greet_live() { : }\n", version: 8 });
				await client.connection.sendNotification(
					DidSaveTextDocumentNotification.type,
					{
						textDocument: { uri },
					},
				);
				await client.edit({ uri: caller, content: "watch_", version: 4 });

				expect(
					(await client.items(caller, 6)).map((item) => item.label),
				).toEqual(["watch_merged"]);
				await client.edit({
					uri,
					content: "greet_pending() { : }\n",
					version: 9,
				});
				fs.writeFileSync(filename, "greet_disk() { : }\n");
				await client.connection.sendNotification(
					DidCloseTextDocumentNotification.type,
					{
						textDocument: { uri },
					},
				);
				await client.edit({ uri: caller, content: "greet_", version: 5 });

				expect(
					(await client.items(caller, 6)).map((item) => item.label),
				).toEqual(["greet_disk"]);
			} finally {
				await client.close();
			}
		},
		TEST_TIMEOUT_MS,
	);

	test(
		"shutdown時に保留中の解析を破棄し、タイマーを残さず終了する",
		async () => {
			const root = createProjectDirectory();
			const filename = path.join(root, "definitions.zsh");
			const uri = pathToFileURL(filename).href;
			fs.writeFileSync(filename, "old() { : }\n");
			const { client, parsed } = createObservedClient(root);

			try {
				await client.initialize({ projectRoot: root, supportsRefresh: false });
				await client.open({ uri, content: "old() { : }\n" });
				await client.items(uri);
				const before = parsed();
				await client.edit({
					uri,
					content: "discarded_on_shutdown() { : }\n",
					version: 2,
				});
				await client.close();

				expect(parsed()).toEqual(before);
			} finally {
				await client.close();
			}
		},
		TEST_TIMEOUT_MS,
	);
}
