import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, vi } from "vitest";
import { createTemporaryDirectories } from "../support/tempDirectories";

const temporaryDirectories = createTemporaryDirectories();

export function createSnapshotFixture(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-function-snapshot-"));
	temporaryDirectories.track(root);

	return root;
}

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});
