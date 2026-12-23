import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import {
	DocumentDiagnosticRequest,
	WorkspaceDiagnosticRequest,
} from "vscode-languageserver/node";
import { createLspClient } from "./client";
import { createProjectDirectory } from "./createProjectDirectory";
import { withRequestTimeout } from "./withRequestTimeout";

const TEST_TIMEOUT_MS = 15000;

describe("startServer", () => {
	describe("診断を取得する場合", () => {
		test(
			"moduleの読み込み宣言を編集すると未編集文書の診断も更新する",
			checkModule,
			TEST_TIMEOUT_MS,
		);
	});
});

async function checkModule() {
	const root = createProjectDirectory();
	fs.writeFileSync(path.join(root, ".zshrc"), "");
	const declaration = path.join(root, "module.zsh");
	const declarationUri = pathToFileURL(declaration).href;
	const caller = pathToFileURL(path.join(root, "caller.zsh")).href;
	fs.writeFileSync(declaration, "zmodload zsh/zpty\n");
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
		await client.documents.open({ uri: caller, content: "zpty\n" });

		expect(await request()).toMatchObject({ items: [] });
		await client.documents.open({
			uri: declarationUri,
			content: "zmodload zsh/zpty\n",
		});
		await client.documents.edit({
			uri: declarationUri,
			content: "",
			version: 2,
		});

		expect(await request()).toMatchObject({
			items: [{ code: "undefined-command" }],
		});
		await client.documents.edit({
			uri: declarationUri,
			content: "zmodload zsh/zpty\n",
			version: 3,
		});

		expect(await request()).toMatchObject({ items: [] });
		const workspace = await withRequestTimeout(
			client.connection.sendRequest(WorkspaceDiagnosticRequest.type, {
				previousResultIds: [],
			}),
		);

		expect(workspace.items.find((item) => item.uri === caller)).toMatchObject({
			version: 1,
			items: [],
		});
	} finally {
		await client.close();
	}
}
