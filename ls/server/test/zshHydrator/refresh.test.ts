import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { createHydrationFixture } from "./refreshFixture";

describe("refreshZshHydrator", () => {
	describe("ファイルの読み込みと再利用を行う場合", () => {
		statCases();
		test("走査中に削除されたファイルを除外する", checkDeletion);
		test("走査中に親がファイルへ置換された項目を除外する", checkParent);
	});
});

function statCases() {
	test("stat後にディレクトリへ置き換わったファイルも除外する", () => {
		const root = createHydrationFixture();
		const file = path.join(root, "sample.zsh");
		fs.writeFileSync(file, "helper() { : }\n");
		const originalRead = fs.readFileSync;
		const replaceFile = vi.fn(() => {
			fs.unlinkSync(file);
			fs.mkdirSync(file);
		});
		vi.spyOn(fs, "readFileSync").mockImplementation((...args) => {
			if (args[0] === file && replaceFile.mock.calls.length === 0) {
				replaceFile();
			}

			return originalRead(...args);
		});

		const result = createZshHydrator(root);

		expect(replaceFile).toHaveBeenCalledOnce();
		expect(result.files.size).toBe(0);
	});

	test("読み取り権限などのI/Oエラーを呼び出し元へ返す", () => {
		const root = createHydrationFixture();
		const file = path.join(root, "sample.zsh");
		fs.writeFileSync(file, "helper() { : }\n");
		const denied = Object.assign(new Error("permission denied"), {
			code: "EACCES",
		});
		const originalStat = fs.statSync;
		vi.spyOn(fs, "statSync").mockImplementation((...args) => {
			if (args[0] === file) {
				throw denied;
			}

			return originalStat(...args);
		});

		expect(() => createZshHydrator(root)).toThrow(denied);
	});
}

function checkDeletion() {
	const root = createHydrationFixture();

	const firstFile = path.join(root, "a.zsh");
	const parent = root;

	const removedFile = path.join(parent, "b.zsh");
	fs.writeFileSync(firstFile, "first() { : }\n");
	fs.writeFileSync(removedFile, "removed() { : }\n");
	const originalStat = fs.statSync;
	const removeFile = vi.fn(() => {
		fs.unlinkSync(removedFile);
	});
	vi.spyOn(fs, "statSync").mockImplementation((...args) => {
		if (args[0] === firstFile && removeFile.mock.calls.length === 0) {
			removeFile();
		}

		return originalStat(...args);
	});

	const result = createZshHydrator(root);

	expect(removeFile).toHaveBeenCalledOnce();
	expect([...result.files.keys()]).toEqual(["a.zsh"]);
	expect(result.files.get("a.zsh")?.index.functions[0].name).toBe("first");
}

function checkParent() {
	const root = createHydrationFixture();

	const firstFile = path.join(root, "a.zsh");
	const parent = path.join(root, "directory");

	fs.mkdirSync(parent);

	const removedFile = path.join(parent, "b.zsh");
	fs.writeFileSync(firstFile, "first() { : }\n");
	fs.writeFileSync(removedFile, "removed() { : }\n");
	const originalStat = fs.statSync;
	const removeFile = vi.fn(() => {
		fs.unlinkSync(removedFile);
		fs.rmdirSync(parent);
		fs.writeFileSync(parent, "replaced");
	});
	vi.spyOn(fs, "statSync").mockImplementation((...args) => {
		if (args[0] === firstFile && removeFile.mock.calls.length === 0) {
			removeFile();
		}

		return originalStat(...args);
	});

	const result = createZshHydrator(root);

	expect(removeFile).toHaveBeenCalledOnce();
	expect([...result.files.keys()]).toEqual(["a.zsh"]);
	expect(result.files.get("a.zsh")?.index.functions[0].name).toBe("first");
}
