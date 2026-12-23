import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { DocumentDiagnosticRequest } from "vscode-languageserver/node";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("コード引数の編集支援を要求する場合", () => {
		test(
			"code引数の診断を元の文字列へ返し、許可値と型アノテーションの編集を反映する",
			checkDiagnostics,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkDiagnostics() {
	const root = createProjectDirectory();
	fs.writeFileSync(path.join(root, ".zshrc"), "");
	const definition = path.join(root, "code.zsh");
	const definitionUri = pathToFileURL(definition).href;
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(
		definition,
		"# $code? [code | 'call_original']: commands\nrun_code() { print \"$code\" }\n",
	);
	const client = createLspClient({
		env: { ...process.env, ZDOTDIR: root },
	});
	const request = () =>
		withRequestTimeout(
			client.connection.sendRequest(DocumentDiagnosticRequest.type, {
				textDocument: { uri: caller },
			}),
		);

	try {
		await client.initialize({ projectRoot: root, supportsRefresh: false });
		const source = "run_code code='fixture_embedded_missing'\n";
		await client.documents.open({ uri: caller, content: source });

		expect(await request()).toMatchObject({
			items: [
				{
					code: "undefined-command",
					range: {
						start: {
							line: 0,
							character: source.indexOf("fixture_embedded_missing"),
						},
					},
				},
			],
		});
		await client.documents.edit({
			uri: caller,
			content: "run_code code=call_original\n",
			version: 2,
		});

		expect(await request()).toMatchObject({ items: [] });
		await client.documents.edit({ uri: caller, content: source, version: 3 });
		await client.documents.open({
			uri: definitionUri,
			content: '# $code?: ordinary text\nrun_code() { print "$code" }\n',
		});

		expect(await request()).toMatchObject({ items: [] });
	} finally {
		await client.close();
	}
}
