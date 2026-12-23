import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import type { ZshHydrator } from "../../src/zshHydrator";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { EmptyZshHydrator } from "../../src/zshHydrator/emptyZshHydrator";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { createTemporaryDirectories } from "../support/tempDirectories";

const temporaryDirectories = createTemporaryDirectories();

function createHydrationFixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "z-hydrator-diff-"));
	temporaryDirectories.track(root);

	return root;
}

function write({
	root,
	file,
	content,
}: {
	readonly root: string;
	readonly file: string;
	readonly content: string;
}) {
	const filename = path.join(root, file);
	fs.mkdirSync(path.dirname(filename), { recursive: true });
	fs.writeFileSync(filename, content);
}

function document({
	root,
	file,
	version,
	content,
}: {
	readonly root: string;
	readonly file: string;
	readonly version: number;
	readonly content: string;
}) {
	return TextDocument.create(
		pathToFileURL(path.join(root, file)).href,
		"shellscript",
		version,
		content,
	);
}

function parity(
	docState: ZshHydrator,
	documents: readonly TextDocument[] = [],
) {
	const fresh = refreshZshHydrator({
		previous: EmptyZshHydrator,
		projectRoot: docState.projectRoot,
		documents,
		options: docState.options,
	});

	expect([...docState.files.keys()]).toEqual([...fresh.files.keys()]);
	expect([...docState.diskPaths].toSorted()).toEqual(
		[...fresh.diskPaths].toSorted(),
	);

	for (const [filename, entry] of docState.files) {
		expect(entry).toEqual(fresh.files.get(filename));
	}
}

afterEach(() => {
	vi.restoreAllMocks();
	temporaryDirectories.cleanup();
});

describe("refreshZshHydrator", () => {
	describe("通知されたファイルだけを更新する場合", incrementalCases);
});

function incrementalCases() {
	test("buffer編集だけならdiskを走査せず、他ファイルのASTを共有する", () => {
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
	});

	test("通知されたdiskだけstat/readし、ASTと変更前の状態を保持する", () => {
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
	});

	test("作成・削除・renameを最終disk状態から反映し、順不同通知でも全走査と一致する", () => {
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
	});

	test("ディスクが変更されても未保存文書を優先する", () => {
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
	});

	test("ディスクから削除されても未保存文書を優先する", () => {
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

		expect(
			closed.files.get("file.zsh")?.index.functions[0].name,
		).toBeUndefined();
		parity(closed);
	});

	test("ディスクがディレクトリへ置換されても未保存文書を優先する", () => {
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

		expect(
			closed.files.get("file.zsh")?.index.functions[0].name,
		).toBeUndefined();
		parity(closed);
	});

	test("buffer-only文書の保存でdisk順序へ移し、未通知のdisk文書もopen時に対象だけ確認する", () => {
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
	});

	test("hiddenパスを含め、git・依存・project外・対象外拡張子のdisk通知を除外する", () => {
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
		expect([...next.files.keys()]).toEqual([
			".config/helper.zsh",
			".hidden.zsh",
		]);
		parity(next);
	});

	test("rootまたは解釈設定が変われば空の差分指定でも全体を作り直す", () => {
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
	});

	test("通知されたパスの権限エラーを返し、以前の状態はそのまま保持する", () => {
		const root = createHydrationFixture();
		write({ root, file: "file.zsh", content: "helper() { : }\n" });
		const previous = createZshHydrator(root);
		const denied = Object.assign(new Error("denied"), { code: "EACCES" });
		const original = fs.statSync;
		vi.spyOn(fs, "statSync").mockImplementation((...args) => {
			if (args[0] === path.join(root, "file.zsh")) {
				throw denied;
			}

			return original(...args);
		});

		expect(() =>
			refreshZshHydrator({
				previous,
				projectRoot: root,
				documents: [],
				changedPaths: ["file.zsh"],
			}),
		).toThrow(denied);
		expect(previous.files.get("file.zsh")?.index.functions[0].name).toBe(
			"helper",
		);
	});
}
