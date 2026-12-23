import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { directivesOf } from "../../src/zshHydrator/directivesOf";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { document } from "./refreshDocument";
import { createHydrationFixture } from "./refreshFixture";

describe("refreshZshHydrator", () => {
	describe("ファイルの読み込みと再利用を行う場合", () => {
		test("解釈設定の変更でdiskとbufferの付加情報を再生成する", checkOptions);
	});
});

function checkOptions() {
	const root = createHydrationFixture();
	const content = "helper() { : } # custom: ignore\n";
	fs.writeFileSync(path.join(root, "disk.zsh"), content);
	const opened = document({ root, name: "buffer.zsh", version: 1, content });
	const first = refreshZshHydrator({
		previous: createZshHydrator(root),
		projectRoot: root,
		documents: [opened],
	});
	const next = refreshZshHydrator({
		previous: first,
		projectRoot: root,
		documents: [opened],
		options: { directiveNamespaces: ["custom"] },
	});

	for (const name of ["disk.zsh", "buffer.zsh"]) {
		const entry = next.files.get(name);

		if (!entry) {
			throw new Error("entry required");
		}

		expect(entry).not.toBe(first.files.get(name));
		expect(entry.syntax.ast.comments.flatMap(directivesOf)).toHaveLength(1);
	}
}
