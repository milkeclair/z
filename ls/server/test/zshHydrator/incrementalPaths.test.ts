import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { createHydrationFixture } from "./incrementalFixture";
import { write } from "./write";

describe("refreshZshHydrator", () => {
	describe("通知されたファイルだけを更新する場合", () => {
		test(
			"通知されたパスの権限エラーを返し、以前の状態はそのまま保持する",
			checkPaths,
		);
	});
});

function checkPaths() {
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
}
