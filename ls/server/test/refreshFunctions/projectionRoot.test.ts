import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { createSnapshotFixture } from "./projectionFixture";

describe("projectFunctions", () => {
	describe("ファイルごとの関数情報を投影する場合", () => {
		test("同じ相対パスのroot切替とproject解除で古い投影を解放する", checkRoot);
	});
});

function checkRoot() {
	const root = createSnapshotFixture({
		"a.zsh": "# First root\nhelper() { : }\n",
	});
	const other = createSnapshotFixture({
		"a.zsh": "# Second root\nhelper() { : }\n",
	});
	const previous = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});
	const next = refreshFunctionSnapshot({
		projectRoot: other,
		previous,
		documents: [],
		changedPaths: [],
	});

	expect(next.functions[0].documentation?.description).toBe("Second root");
	expect(next.targets.get("helper")?.[0].location.uri).toBe(
		pathToFileURL(path.join(other, "a.zsh")).href,
	);
	expect([...next.fileProjections.keys()]).not.toContain(
		[...previous.fileProjections.keys()][0],
	);
	const cleared = refreshFunctionSnapshot({
		projectRoot: "",
		previous: next,
		documents: [],
	});

	expect(cleared.fileProjections.size).toBe(0);
	expect(cleared.targets.size).toBe(0);
	expect(cleared.functions).toEqual([]);
	expect(previous.functions[0].documentation?.description).toBe("First root");
}
