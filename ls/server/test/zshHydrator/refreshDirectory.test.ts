import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { directivesOf } from "../../src/zshHydrator/directivesOf";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { document } from "./refreshDocument";
import { createHydrationFixture } from "./refreshFixture";

describe("refreshZshHydrator", () => {
	describe("ファイルの読み込みと再利用を行う場合", () => {
		test("走査中にディレクトリへ置換された項目を除外する", checkDirectory);
		test(
			"同じversionと長さで開き直した文書も内容が変われば再解析する",
			checkVersion,
		);
		test(
			"project未選択の空状態でも解釈設定を次のrefreshへ引き継ぐ",
			checkNoProject,
		);
	});
});

function checkDirectory() {
	const root = createHydrationFixture();

	const firstFile = path.join(root, "a.zsh");
	const parent = root;

	const removedFile = path.join(parent, "b.zsh");
	fs.writeFileSync(firstFile, "first() { : }\n");
	fs.writeFileSync(removedFile, "removed() { : }\n");
	const originalStat = fs.statSync;
	const removeFile = vi.fn(() => {
		fs.unlinkSync(removedFile);
		fs.mkdirSync(removedFile);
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

function checkVersion() {
	const root = createHydrationFixture();
	const first = refreshZshHydrator({
		previous: createZshHydrator(root),
		projectRoot: root,
		documents: [
			document({
				root,
				name: "sample.zsh",
				version: 1,
				content: "first() { : }\n",
			}),
		],
	});
	const next = refreshZshHydrator({
		previous: first,
		projectRoot: root,
		documents: [
			document({
				root,
				name: "sample.zsh",
				version: 1,
				content: "other() { : }\n",
			}),
		],
	});

	expect(next.files.get("sample.zsh")?.index.functions[0].name).toBe("other");
	expect(next.files.get("sample.zsh")).not.toBe(first.files.get("sample.zsh"));
	expect(first.files.get("sample.zsh")?.index.functions[0].name).toBe("first");
	const unchanged = refreshZshHydrator({
		previous: next,
		projectRoot: root,
		documents: [
			document({
				root,
				name: "sample.zsh",
				version: 1,
				content: "other() { : }\n",
			}),
		],
	});

	expect(unchanged.files.get("sample.zsh")).toBe(next.files.get("sample.zsh"));
}

function checkNoProject() {
	const root = createHydrationFixture();
	fs.writeFileSync(
		path.join(root, "sample.zsh"),
		"helper() { : } # custom: ignore\n",
	);
	const empty = createZshHydrator("", { directiveNamespaces: ["custom"] });

	expect(empty.options.directiveNamespaces).toEqual(["custom"]);
	const next = refreshZshHydrator({
		previous: empty,
		projectRoot: root,
		documents: [],
	});

	expect(
		next.files.get("sample.zsh")?.syntax.ast.comments.flatMap(directivesOf),
	).toHaveLength(1);
}
