import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { temporaryDirectories } from "./temporaryDirectories";

export function createProjectDirectory(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-lsp-stdio-"));
	temporaryDirectories.track(root);

	return root;
}
