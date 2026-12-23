import { describe, expect, test } from "vitest";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { document } from "./projectionDocument";
import { createSnapshotFixture } from "./projectionFixture";

describe("projectFunctions", () => {
	describe("ファイルごとの関数情報を投影する場合", () => {
		test(
			"変更した関数の説明・引数・位置だけを更新し、未変更の関数情報を共有する",
			checkChanges,
		);
		test(
			"同名候補を持つファイルを編集しても、別ファイルの候補と以前の配列を変更しない",
			checkCandidates,
		);
	});
});

function checkChanges() {
	const root = createSnapshotFixture({
		"a.zsh": "# Old description\n# $1: old argument\nhelper() { : }\n",
		"b.zsh": "# Stable description\n# $1: stable argument\nstable() { : }\n",
	});
	const previous = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});
	const opened = document({
		root,
		file: "a.zsh",
		version: 1,
		content: "\n# New description\n# $2?: next argument\nhelper() { : }\n",
	});
	const next = refreshFunctionSnapshot({
		projectRoot: root,
		previous,
		documents: [opened],
		changedPaths: [],
	});

	const definitionLine = 4;
	expect(next.functions[0]).toMatchObject({
		line: definitionLine,
		args: [
			{ position: 2, name: "next argument", annotation: { optional: true } },
		],
		documentation: { description: "New description" },
	});
	expect(
		next.targets.get("helper")?.[0].location.nameNode.range.start.line,
	).toBe(definitionLine - 1);
	expect(next.targets.get("helper")?.[0].definition).not.toBe(
		previous.targets.get("helper")?.[0].definition,
	);
	expect(next.functions[1]).toBe(previous.functions[1]);
	expect(next.functions[1].args).toBe(previous.functions[1].args);
	expect(next.functions[1].documentation).toBe(
		previous.functions[1].documentation,
	);
	expect(next.targets.get("stable")?.[0]).toBe(
		previous.targets.get("stable")?.[0],
	);
	expect(previous.functions[0]).toMatchObject({
		line: 3,
		documentation: { description: "Old description" },
	});
	const fresh = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [opened],
	});

	expect(next.functions).toEqual(fresh.functions);
	expect(next.targets).toEqual(fresh.targets);
}

function checkCandidates() {
	const root = createSnapshotFixture({
		"a.zsh": "helper() { : }\n",
		"b.zsh": "# $1: second\nhelper() { : }\n",
	});
	const previous = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});
	const candidates = previous.targets.get("helper");

	expect(candidates?.length).toBe(2);
	const next = refreshFunctionSnapshot({
		projectRoot: root,
		previous,
		changedPaths: [],
		documents: [
			document({
				root,
				file: "a.zsh",
				version: 1,
				content: "renamed() { : }\n",
			}),
		],
	});

	expect(next.targets.get("helper")).toHaveLength(1);
	expect(next.targets.get("helper")?.[0]).toBe(candidates?.[1]);
	expect(previous.targets.get("helper")).toBe(candidates);
	expect(candidates?.map((target) => target.info.file)).toEqual([
		"a.zsh",
		"b.zsh",
	]);
	expect(next.functions.map((info) => info.name)).toEqual([
		"renamed",
		"helper",
	]);
}
