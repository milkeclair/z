import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { Lexer } from "../../src/zshParser/lexer";
import { document } from "./document";
import { createSnapshotFixture } from "./mainFixture";

describe("refreshFunctionSnapshot", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test("例示中の引数タグを互換引数へ混ぜない", checkExample);
		test(
			"編集したbufferだけを再解析し、変更のないsnapshotと互換ビューを再利用する",
			checkBuffer,
		);
	});
});

function checkExample() {
	const root = createSnapshotFixture();
	const result = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [
			document({
				root,
				file: "new.zsh",
				version: 1,
				content: "# $1: real\n# example:\n#   $2: example\nhelper() { : }\n",
			}),
		],
	});

	expect(result.functions[0].args).toEqual([
		{
			position: 1,
			name: "real",
			annotation: { optional: false },
			isNamed: false,
		},
	]);
}

function checkBuffer() {
	const root = createSnapshotFixture();
	fs.writeFileSync(path.join(root, "a.zsh"), "first() { : }\n");
	fs.writeFileSync(path.join(root, "b.zsh"), "second() { : }\n");
	const first = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});
	const spy = vi.spyOn(Lexer, "tokenize");

	expect(
		refreshFunctionSnapshot({
			previous: first,
			projectRoot: root,
			documents: [],
		}),
	).toBe(first);
	expect(spy).not.toHaveBeenCalled();
	const changed = refreshFunctionSnapshot({
		previous: first,
		projectRoot: root,
		documents: [
			document({
				root,
				file: "a.zsh",
				version: 1,
				content: "edited() { : }\n",
			}),
		],
	});

	expect(spy).toHaveBeenCalledTimes(1);
	expect(changed.hydrator.files.get("b.zsh")).toBe(
		first.hydrator.files.get("b.zsh"),
	);
	expect(changed.functions.map((fn) => fn.name)).toEqual(["edited", "second"]);
	expect(first.functions.map((fn) => fn.name)).toEqual(["first", "second"]);
}
