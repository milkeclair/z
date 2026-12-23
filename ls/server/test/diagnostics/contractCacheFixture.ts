import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { readShellEnvironment } from "../../src/diagnostics/environment";
import type { DiagnosticSnapshot } from "../../src/diagnostics/snapshot";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import {
	type FunctionSnapshot,
	refreshFunctionSnapshot,
} from "../../src/refreshFunctions/main";
import { createTemporaryDirectories } from "../support/tempDirectories";
import { environmentReference } from "./contractCacheEnvironmentReference";
import { original } from "./original";

const temporaryDirectories = createTemporaryDirectories();

const shellRoot = fs.mkdtempSync(path.join(os.tmpdir(), "z-contract-shell-"));

beforeAll(async () => {
	fs.writeFileSync(path.join(shellRoot, ".zshrc"), "");
	environmentReference.replace(
		await readShellEnvironment({ env: { ...process.env, ZDOTDIR: shellRoot } }),
	);

	expect(environmentReference.read().kind).toBe("available");
});

afterAll(() => fs.rmSync(shellRoot, { recursive: true, force: true }));

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});

export function createDiagnosticProject(
	definitions = original,
	caller = "greet one\n",
) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-contract-cache-"));
	temporaryDirectories.track(root);
	const filename = path.join(root, "definitions.zsh");
	fs.writeFileSync(filename, definitions);
	const uri = pathToFileURL(filename).href;
	const document = TextDocument.create(
		pathToFileURL(path.join(root, "caller.zsh")).href,
		"shellscript",
		1,
		caller,
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [document],
	});
	const diagnostics = refreshDiagnosticSnapshot({
		snapshot,
		environment: environmentReference.read(),
	});

	return {
		root,
		definition: { filename, uri },
		document,
		snapshot,
		diagnostics,
	};
}

export type DiagnosticState = {
	readonly snapshot: FunctionSnapshot;
	readonly diagnostics: DiagnosticSnapshot;
};
