import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { document } from "./document";
import { createHydrationFixture } from "./incrementalFixture";
import { parity } from "./parity";
import { write } from "./write";

describe("refreshZshHydrator", () => {
	describe("通知されたファイルだけを更新する場合", () => {
		test("ディスクが変更されても未保存文書を優先する", checkChanged);
		test("ディスクから削除されても未保存文書を優先する", checkRemoval);
		test(
			"ディスクがディレクトリへ置換されても未保存文書を優先する",
			checkDirectory,
		);
	});
});

function checkChanged() {
	const root = createHydrationFixture();
	write({ root, file: "file.zsh", content: "disk() { : }\n" });
	const opened = document({
		root,
		file: "file.zsh",
		version: 1,
		content: "live() { : }\n",
	});
	const previous = refreshZshHydrator({
		previous: createZshHydrator(root),
		projectRoot: root,
		documents: [opened],
		changedPaths: [],
	});

	write({ root, file: "file.zsh", content: "saved() { : }\n" });

	const next = refreshZshHydrator({
		previous,
		projectRoot: root,
		documents: [opened],
		changedPaths: ["file.zsh"],
	});

	expect(next.files.get("file.zsh")).toBe(previous.files.get("file.zsh"));
	parity(next, [opened]);
	const closed = refreshZshHydrator({
		previous: next,
		projectRoot: root,
		documents: [],
		changedPaths: [],
	});

	expect(closed.files.get("file.zsh")?.index.functions[0].name).toBe("saved");
	parity(closed);
}

function checkRemoval() {
	const root = createHydrationFixture();
	write({ root, file: "file.zsh", content: "disk() { : }\n" });
	const opened = document({
		root,
		file: "file.zsh",
		version: 1,
		content: "live() { : }\n",
	});
	const previous = refreshZshHydrator({
		previous: createZshHydrator(root),
		projectRoot: root,
		documents: [opened],
		changedPaths: [],
	});

	fs.unlinkSync(path.join(root, "file.zsh"));

	const next = refreshZshHydrator({
		previous,
		projectRoot: root,
		documents: [opened],
		changedPaths: ["file.zsh"],
	});

	expect(next.files.get("file.zsh")).toBe(previous.files.get("file.zsh"));
	parity(next, [opened]);
	const closed = refreshZshHydrator({
		previous: next,
		projectRoot: root,
		documents: [],
		changedPaths: [],
	});

	expect(closed.files.get("file.zsh")?.index.functions[0].name).toBeUndefined();
	parity(closed);
}

function checkDirectory() {
	const root = createHydrationFixture();
	write({ root, file: "file.zsh", content: "disk() { : }\n" });
	const opened = document({
		root,
		file: "file.zsh",
		version: 1,
		content: "live() { : }\n",
	});
	const previous = refreshZshHydrator({
		previous: createZshHydrator(root),
		projectRoot: root,
		documents: [opened],
		changedPaths: [],
	});

	fs.unlinkSync(path.join(root, "file.zsh"));

	fs.mkdirSync(path.join(root, "file.zsh"));

	const next = refreshZshHydrator({
		previous,
		projectRoot: root,
		documents: [opened],
		changedPaths: ["file.zsh"],
	});

	expect(next.files.get("file.zsh")).toBe(previous.files.get("file.zsh"));
	parity(next, [opened]);
	const closed = refreshZshHydrator({
		previous: next,
		projectRoot: root,
		documents: [],
		changedPaths: [],
	});

	expect(closed.files.get("file.zsh")?.index.functions[0].name).toBeUndefined();
	parity(closed);
}
