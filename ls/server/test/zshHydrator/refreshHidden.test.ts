import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { createHydrationFixture } from "./refreshFixture";

const FIXED_TIMESTAMP = 1700000000;

describe("refreshZshHydrator", () => {
	describe("ファイルの読み込みと再利用を行う場合", () => {
		test("隠しファイルと隠しディレクトリ内のdisk文書も読み込む", checkHidden);
		test("同じsizeとmtimeに戻したdiskの編集も再解析する", checkMetadata);
		test(
			"変更のないdiskファイルのASTを再利用し、削除ファイルを除去する",
			checkReuse,
		);
	});
});

function checkHidden() {
	const root = createHydrationFixture();
	fs.mkdirSync(path.join(root, ".config"));
	fs.mkdirSync(path.join(root, ".git"));
	fs.mkdirSync(path.join(root, ".config", ".git"));
	fs.mkdirSync(path.join(root, "node_modules"));
	fs.writeFileSync(path.join(root, ".hidden.zsh"), "hidden() { : }\n");
	fs.writeFileSync(
		path.join(root, ".config", "sample.zsh"),
		"configured() { : }\n",
	);
	fs.writeFileSync(
		path.join(root, ".config", ".git", "ignored.zsh"),
		"nested_git_ignored() { : }\n",
	);
	fs.writeFileSync(
		path.join(root, ".git", "ignored.zsh"),
		"git_ignored() { : }\n",
	);
	fs.writeFileSync(
		path.join(root, "node_modules", "ignored.zsh"),
		"dependency_ignored() { : }\n",
	);

	expect([...createZshHydrator(root).files.keys()].toSorted()).toEqual([
		".config/sample.zsh",
		".hidden.zsh",
	]);
}

function checkMetadata() {
	const root = createHydrationFixture();
	const file = path.join(root, "sample.zsh");
	fs.writeFileSync(file, "first() { : }\n");
	fs.utimesSync(file, FIXED_TIMESTAMP, FIXED_TIMESTAMP);
	const first = createZshHydrator(root);
	const stat = fs.statSync(file);
	fs.writeFileSync(file, "other() { : }\n");
	fs.utimesSync(file, stat.atime, stat.mtime);

	expect(fs.statSync(file).mtimeMs).toBe(stat.mtimeMs);
	expect(fs.statSync(file).size).toBe(stat.size);
	const next = refreshZshHydrator({
		previous: first,
		projectRoot: root,
		documents: [],
	});

	expect(next.files.get("sample.zsh")?.index.functions[0].name).toBe("other");
	expect(next.files.get("sample.zsh")).not.toBe(first.files.get("sample.zsh"));
}

function checkReuse() {
	const root = createHydrationFixture();
	fs.writeFileSync(
		path.join(root, "sample.zsh"),
		"# $1: disk\nhelper() { : }\n",
	);
	const first = createZshHydrator(root);
	const again = refreshZshHydrator({
		previous: first,
		projectRoot: root,
		documents: [],
	});

	expect(again.files.get("sample.zsh")).toBe(first.files.get("sample.zsh"));
	fs.unlinkSync(path.join(root, "sample.zsh"));
	const removed = refreshZshHydrator({
		previous: again,
		projectRoot: root,
		documents: [],
	});

	expect(removed.files.size).toBe(0);
	expect(first.files.size).toBe(1);
}
