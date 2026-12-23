import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { createTemporaryDirectories } from "../support/tempDirectories";

const temporaryDirectories = createTemporaryDirectories();

export function createDiagnosticProject() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-lsp-env-"));
	temporaryDirectories.track(root);
	fs.mkdirSync(path.join(root, "bin"));
	fs.mkdirSync(path.join(root, "functions"));
	fs.writeFileSync(
		path.join(root, "bin", "fixture-command"),
		"#!/bin/sh\nexit 0\n",
		{
			mode: 0o755,
		},
	);
	fs.writeFileSync(
		path.join(root, "functions", "fixture-autoload"),
		"print loaded > " +
			JSON.stringify(path.join(root, "autoload-executed")) +
			"\n",
	);
	const rc = [
		"path=(" + JSON.stringify(path.join(root, "bin")) + " $path)",
		"fpath=(" + JSON.stringify(path.join(root, "functions")) + " $fpath)",
		"alias fixture-alias='print alias'",
		"fixture-function() { : }",
		"autoload -Uz fixture-autoload",
	].join("\n");
	fs.writeFileSync(path.join(root, ".zshrc"), rc);

	return { root, env: { ...process.env, ZDOTDIR: root } };
}

afterEach(() => {
	temporaryDirectories.cleanup();
});
