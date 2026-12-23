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
			"buffer-only文書の保存でdisk順序へ移し、未通知のdisk文書もopen時に対象だけ確認する",
			checkBuffer,
		);
		test(
			"hiddenパスを含め、git・依存・project外・対象外拡張子のdisk通知を除外する",
			checkHidden,
		);
		test(
			"rootまたは解釈設定が変われば空の差分指定でも全体を作り直す",
			checkRoot,
		);
	});
});

function checkBuffer() {
	const root = createHydrationFixture();
	write({ root, file: "z.zsh", content: "same() { : }\n" });
	const initial = createZshHydrator(root);
	const opened = document({
		root,
		file: "a.zsh",
		version: 1,
		content: "same() { : }\n",
	});
	const live = refreshZshHydrator({
		previous: initial,
		projectRoot: root,
		documents: [opened],
		changedPaths: [],
	});

	expect([...live.files.keys()]).toEqual(["z.zsh", "a.zsh"]);
	write({ root, file: "a.zsh", content: opened.getText() });
	const saved = refreshZshHydrator({
		previous: live,
		projectRoot: root,
		documents: [opened],
		changedPaths: ["a.zsh"],
	});

	expect([...saved.files.keys()]).toEqual(["a.zsh", "z.zsh"]);
	expect(saved.files.get("a.zsh")).toBe(live.files.get("a.zsh"));
	parity(saved, [opened]);
	write({ root, file: "new.zsh", content: "new_disk() { : }\n" });
	const additional = document({
		root,
		file: "new.zsh",
		version: 1,
		content: "new_live() { : }\n",
	});
	const next = refreshZshHydrator({
		previous: saved,
		projectRoot: root,
		documents: [opened, additional],
		changedPaths: [],
	});
	parity(next, [opened, additional]);
}

function checkHidden() {
	const root = createHydrationFixture();
	const previous = createZshHydrator(root);

	for (const file of [
		".hidden.zsh",
		".config/helper.zsh",
		".git/ignored.zsh",
		"node_modules/ignored.zsh",
		"ignored.txt",
	]) {
		write({ root, file, content: "helper() { : }\n" });
	}

	const outside = path.join(
		path.dirname(root),
		path.basename(root) + "-outside.zsh",
	);
	const stat = vi.spyOn(fs, "statSync");
	const next = refreshZshHydrator({
		previous,
		projectRoot: root,
		documents: [],
		changedPaths: [
			".hidden.zsh",
			".config/helper.zsh",
			".git/ignored.zsh",
			"node_modules/ignored.zsh",
			"ignored.txt",
			outside,
		],
	});

	expect(stat.mock.calls.map((args) => args[0])).toEqual([
		path.join(root, ".hidden.zsh"),
		path.join(root, ".config/helper.zsh"),
	]);
	expect([...next.files.keys()]).toEqual([".config/helper.zsh", ".hidden.zsh"]);
	parity(next);
}

function checkRoot() {
	const first = createHydrationFixture();
	const second = createHydrationFixture();
	write({ root: first, file: "first.zsh", content: "first() { : }\n" });
	write({
		root: second,
		file: "second.zsh",
		content: "second() { : } # custom: ignore\n",
	});
	const previous = createZshHydrator(first);
	const moved = refreshZshHydrator({
		previous,
		projectRoot: second,
		documents: [],
		changedPaths: [],
	});

	expect([...moved.files.keys()]).toEqual(["second.zsh"]);
	const configured = refreshZshHydrator({
		previous: moved,
		projectRoot: second,
		documents: [],
		changedPaths: [],
		options: { directiveNamespaces: ["custom"] },
	});

	expect(configured.files.get("second.zsh")).not.toBe(
		moved.files.get("second.zsh"),
	);
	parity(configured);
}
