import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import type { InitializeParams } from "vscode-languageserver/node";
import { zInitialize } from "../../src/connection/initialize";
import { createTemporaryDirectories } from "../support/tempDirectories";

type LegacyRoots = { rootUri?: string | null; rootPath?: string | null };

const temporaryDirectories = createTemporaryDirectories();

function createTestProject(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-initialize-"));
	temporaryDirectories.track(root);

	return root;
}

afterEach(() => {
	temporaryDirectories.cleanup();
});

function initialize(
	params: Omit<Partial<InitializeParams>, "rootUri" | "rootPath"> & LegacyRoots,
) {
	const input = {
		processId: null,
		rootUri: null,
		capabilities: {},
		...params,
	};

	return zInitialize(input);
}

describe("zInitialize", () => {
	describe("プロジェクトを初期化する場合", initializeCases);
});

function initializeCases() {
	test("workspaceフォルダをzPathより優先して一般名の関数を取得する", () => {
		const root = createTestProject();
		const legacy = createTestProject();
		fs.writeFileSync(path.join(root, "sample.zsh"), "greet() { : }\n");
		fs.writeFileSync(path.join(legacy, "legacy.zsh"), "z.legacy() { : }\n");
		const result = initialize({
			workspaceFolders: [{ uri: pathToFileURL(root).href, name: "workspace" }],
			initializationOptions: { zPath: legacy },
		});

		expect(result.projectRoot).toBe(root);
		expect(result.snapshot.functions.map((fn) => fn.name)).toEqual(["greet"]);
		expect(result.snapshot.hydrator.projectRoot).toBe(root);
		expect(
			result.serverCapabilities.capabilities.textDocumentSync,
		).toMatchObject({ save: true });
	});

	test("rootUriと旧rootPathをローカルルートとして扱う", () => {
		const root = createTestProject();

		expect(initialize({ rootUri: pathToFileURL(root).href }).projectRoot).toBe(
			root,
		);
		expect(initialize({ rootPath: root }).projectRoot).toBe(root);
		expect(
			initialize({ rootUri: "untitled:root", rootPath: root }).projectRoot,
		).toBe(root);
	});

	test("workspaceのない既存クライアントは設定したzPathへフォールバックする", () => {
		const root = createTestProject();
		fs.writeFileSync(path.join(root, "sample.zsh"), "z.legacy() { : }\n");
		const result = initialize({ initializationOptions: { zPath: root } });

		expect(result.workspaceRoot).toBe("");
		expect(result.projectRoot).toBe(root);
		expect(result.snapshot.functions[0].name).toBe("z.legacy");
	});
}
