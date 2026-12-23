import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { document } from "./projectionDocument";
import { createSnapshotFixture } from "./projectionFixture";

describe("projectFunctions", () => {
	describe("ファイルごとの関数情報を投影する場合", () => {
		test(
			"保存とcloseで最新のdiskへ戻し、無関係なファイルの投影を共有する",
			checkSaved,
		);
		test(
			"複数名を持つ定義を一度だけ変換し、他ファイルの編集で共有する",
			checkAliases,
		);
	});
});

function checkSaved() {
	const root = createSnapshotFixture({
		"a.zsh": "# Disk\nhelper() { : }\n",
		"b.zsh": "stable() { : }\n",
	});
	const opened = document({
		root,
		file: "a.zsh",
		version: 1,
		content: "# Buffer\nhelper() { : }\n",
	});
	const previous = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [opened],
	});
	fs.writeFileSync(path.join(root, "a.zsh"), "# Saved\nhelper() { : }\n");
	const savedDocument = document({
		root,
		file: "a.zsh",
		version: 2,
		content: "# Saved\nhelper() { : }\n",
	});
	const saved = refreshFunctionSnapshot({
		projectRoot: root,
		previous,
		documents: [savedDocument],
		changedPaths: ["a.zsh"],
	});
	fs.writeFileSync(
		path.join(root, "a.zsh"),
		"\n# Latest disk\nhelper() { : }\n",
	);
	const closed = refreshFunctionSnapshot({
		projectRoot: root,
		previous: saved,
		documents: [],
		changedPaths: [],
	});

	expect(saved.functions[0].documentation?.description).toBe("Saved");
	expect(closed.functions[0]).toMatchObject({
		line: 3,
		documentation: { description: "Latest disk" },
	});
	expect(closed.functions[1]).toBe(previous.functions[1]);
	expect(saved.targets.get("stable")?.[0]).toBe(
		previous.targets.get("stable")?.[0],
	);
	expect(closed.targets.get("stable")?.[0]).toBe(
		previous.targets.get("stable")?.[0],
	);
	expect(previous.functions[0].documentation?.description).toBe("Buffer");
	const fresh = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});

	expect(closed.functions).toEqual(fresh.functions);
	expect(closed.targets).toEqual(fresh.targets);
}

function checkAliases() {
	const root = createSnapshotFixture({
		"a.zsh": "# $1: shared argument\nfunction -T first second () { : }\n",
		"b.zsh": "other() { : }\n",
	});
	const previous = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});

	expect(previous.functions.map((info) => info.name)).toEqual([
		"first",
		"second",
		"other",
	]);
	expect(previous.functions[0].args).toBe(previous.functions[1].args);
	expect(previous.functions[0].args).toHaveLength(1);
	expect(previous.targets.get("first")?.[0].definition).toBe(
		previous.targets.get("second")?.[0].definition,
	);
	const next = refreshFunctionSnapshot({
		projectRoot: root,
		previous,
		changedPaths: [],
		documents: [
			document({
				root,
				file: "b.zsh",
				version: 1,
				content: "edited() { : }\n",
			}),
		],
	});

	expect(next.functions[0]).toBe(previous.functions[0]);
	expect(next.functions[1]).toBe(previous.functions[1]);
	expect(next.targets.get("second")?.[0]).toBe(
		previous.targets.get("second")?.[0],
	);
	expect(next.functions.map((info) => info.name)).toEqual([
		"first",
		"second",
		"edited",
	]);
}
