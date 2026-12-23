import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { numberRange } from "../../src/util/numberRange";
import { document } from "./projectionDocument";
import { createSnapshotFixture } from "./projectionFixture";

describe("projectFunctions", () => {
	describe("ファイルごとの関数情報を投影する場合", () => {
		test(
			"rename・削除・関数の消失で不要な投影を外し、候補を全走査と一致させる",
			checkRename,
		);
		test("連続編集でも現在のhydrationだけをキャッシュに保持する", checkLatest);
	});
});

function checkRename() {
	const root = createSnapshotFixture({
		"a.zsh": "first() { : }\n",
		"b.zsh": "second() { : }\n",
	});
	const previous = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});
	const oldFile = previous.hydrator.files.get("a.zsh");

	expect(oldFile).toBeDefined();
	fs.renameSync(path.join(root, "a.zsh"), path.join(root, "c.zsh"));
	const renamed = refreshFunctionSnapshot({
		projectRoot: root,
		previous,
		documents: [],
		changedPaths: ["a.zsh", "c.zsh"],
	});

	expect([...renamed.fileProjections.keys()]).not.toContain(oldFile);
	expect(renamed.fileProjections.size).toBe(2);
	expect(renamed.functions.map((info) => info.file)).toEqual([
		"b.zsh",
		"c.zsh",
	]);
	expect(renamed.targets.get("second")?.[0]).toBe(
		previous.targets.get("second")?.[0],
	);
	expect(renamed.targets.get("first")?.[0].location.uri).toBe(
		pathToFileURL(path.join(root, "c.zsh")).href,
	);
	compareFresh(root, renamed);
	fs.unlinkSync(path.join(root, "c.zsh"));
	fs.writeFileSync(path.join(root, "b.zsh"), "print done\n");
	const removed = refreshFunctionSnapshot({
		projectRoot: root,
		previous: renamed,
		documents: [],
		changedPaths: ["b.zsh", "c.zsh"],
	});

	expect(removed.fileProjections.size).toBe(0);
	expect(removed.functions).toEqual([]);
	expect(removed.targets.size).toBe(0);
	expect(previous.fileProjections.size).toBe(2);
}

function checkLatest() {
	const root = createSnapshotFixture({ "a.zsh": "helper() { : }\n" });
	const initial = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});
	numberRange({ start: 1, end: 21 }).reduce((previous, version) => {
		const next = refreshFunctionSnapshot({
			projectRoot: root,
			previous,
			changedPaths: [],
			documents: [
				document({
					root,
					file: "a.zsh",
					version,
					content: "# edit " + version + "\nhelper() { : }\n",
				}),
			],
		});

		expect(next.fileProjections.size).toBe(1);
		expect([...next.fileProjections.keys()]).toEqual([
			...next.hydrator.files.values(),
		]);
		expect([...next.fileProjections.keys()]).not.toContain(
			[...previous.fileProjections.keys()][0],
		);
		expect(previous.fileProjections.size).toBe(1);

		return next;
	}, initial);
}

function compareFresh(
	root: string,
	renamed: Pick<
		ReturnType<typeof refreshFunctionSnapshot>,
		"functions" | "targets"
	>,
) {
	const fresh = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});

	expect(renamed.functions).toEqual(fresh.functions);
	expect(renamed.targets).toEqual(fresh.targets);
}
