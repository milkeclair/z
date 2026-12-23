import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { createTemporaryDirectories } from "../support/tempDirectories";

const temporaryDirectories = createTemporaryDirectories();

export function createSnapshotFixture(
	files: Readonly<Record<string, string>>,
): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-file-projection-"));
	temporaryDirectories.track(root);

	for (const [file, content] of Object.entries(files)) {
		fs.writeFileSync(path.join(root, file), content);
	}

	return root;
}

afterEach(() => {
	temporaryDirectories.cleanup();
});
