import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, vi } from "vitest";
import { createTemporaryDirectories } from "../support/tempDirectories";

const temporaryDirectories = createTemporaryDirectories();

export function createHydrationFixture(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-hydrator-test-"));
	temporaryDirectories.track(root);

	return root;
}

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});
