import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { document } from "./document";
import { createHydrationFixture } from "./incrementalFixture";
import { parity } from "./parity";
import { write } from "./write";

describe("refreshZshHydrator", () => {
	describe("通知されたファイルだけを更新する場合", () => {
		test(
			"buffer編集だけならdiskを走査せず、他ファイルのASTを共有する",
			checkEdits,
		);
		test(
			"通知されたdiskだけstat/readし、ASTと変更前の状態を保持する",
			checkDisk,
		);
		test(
			"作成・削除・renameを最終disk状態から反映し、順不同通知でも全走査と一致する",
			checkCreate,
		);
	});
});

function checkEdits() {
	const root = createHydrationFixture();
	write({ root, file: "a.zsh", content: "first() { : }\n" });
	write({ root, file: "b.zsh", content: "second() { : }\n" });
	const previous = createZshHydrator(root);
	const opened = document({
		root,
		file: "a.zsh",
		version: 1,
		content: "edited() { : }\n",
	});
	const stat = vi.spyOn(fs, "statSync");
	const directories = vi.spyOn(fs, "readdirSync");
	const next = refreshZshHydrator({
		previous,
		projectRoot: root,
		documents: [opened],
		changedPaths: [],
	});

	expect(stat).not.toHaveBeenCalled();
	expect(directories).not.toHaveBeenCalled();
	expect(next.files.get("a.zsh")?.index.functions[0].name).toBe("edited");
	expect(next.files.get("b.zsh")).toBe(previous.files.get("b.zsh"));
	expect(
		refreshZshHydrator({
			previous: next,
			projectRoot: root,
			documents: [opened],
			changedPaths: [],
		}),
	).toBe(next);
	parity(next, [opened]);
}

function checkDisk() {
	const root = createHydrationFixture();
	write({ root, file: "a.zsh", content: "first() { : }\n" });
	write({ root, file: "b.zsh", content: "second() { : }\n" });
	const previous = createZshHydrator(root);
	write({ root, file: "a.zsh", content: "changed() { : }\n" });
	const stat = vi.spyOn(fs, "statSync");
	const read = vi.spyOn(fs, "readFileSync");
	const directories = vi.spyOn(fs, "readdirSync");
	const next = refreshZshHydrator({
		previous,
		projectRoot: root,
		documents: [],
		changedPaths: ["a.zsh", path.join(root, "a.zsh")],
	});

	expect(stat.mock.calls.map((args) => args[0])).toEqual([
		path.join(root, "a.zsh"),
	]);
	expect(read.mock.calls.map((args) => args[0])).toEqual([
		path.join(root, "a.zsh"),
	]);
	expect(directories).not.toHaveBeenCalled();
	expect(next.files.get("b.zsh")).toBe(previous.files.get("b.zsh"));
	expect(previous.files.get("a.zsh")?.index.functions[0].name).toBe("first");
	expect(next.files.get("a.zsh")?.index.functions[0].name).toBe("changed");
	parity(next);
}

function checkCreate() {
	const root = createHydrationFixture();
	write({ root, file: "z.zsh", content: "last() { : }\n" });
	write({ root, file: "old.zsh", content: "old() { : }\n" });
	const previous = createZshHydrator(root);
	fs.renameSync(path.join(root, "old.zsh"), path.join(root, "a.zsh"));
	write({ root, file: "b.zsh", content: "added() { : }\n" });
	const next = refreshZshHydrator({
		previous,
		projectRoot: root,
		documents: [],
		changedPaths: ["b.zsh", "old.zsh", "a.zsh", "b.zsh"],
	});

	expect([...next.files.keys()]).toEqual(["a.zsh", "b.zsh", "z.zsh"]);
	parity(next);

	expect(
		refreshZshHydrator({
			previous: next,
			projectRoot: root,
			documents: [],
			changedPaths: ["old.zsh", "b.zsh"],
		}),
	).toBe(next);
}
