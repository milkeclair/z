import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { document } from "./document";
import { createSnapshotFixture } from "./mainFixture";

describe("refreshFunctionSnapshot", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test("呼び出し側だけの編集では関数情報の投影を再利用する", checkCaller);
		test(
			"一般名・入れ子・function形式をASTから互換ビューへ変換する",
			checkProjection,
		);
	});
});

function checkCaller() {
	const root = createSnapshotFixture();
	fs.writeFileSync(path.join(root, "functions.zsh"), "helper() { : }\n");
	const first = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});
	const next = refreshFunctionSnapshot({
		previous: first,
		projectRoot: root,
		documents: [
			document({
				root,
				file: "caller.zsh",
				version: 1,
				content: "helper x\n",
			}),
		],
	});

	expect(next).not.toBe(first);
	expect(next.hydrator.files.has("caller.zsh")).toBe(true);
	expect(next.functions).toBe(first.functions);
	expect(next.fileProjections).toBe(first.fileProjections);
	expect(first.hydrator.files.has("caller.zsh")).toBe(false);
}

function checkProjection() {
	const root = createSnapshotFixture();
	fs.writeFileSync(
		path.join(root, "sample.zsh"),
		[
			"# $2?: second",
			"# $1: first",
			"# $@: tail",
			"# $one: option one",
			"# $two?: option two",
			"greet() { inner() { : } }",
			"function alternative",
			"{ : }",
			"",
		].join("\n"),
	);
	const result = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [],
	});

	const declarationLine = 6;
	expect(result.functions.map((fn) => [fn.name, fn.line])).toEqual([
		["greet", declarationLine],
		["inner", declarationLine],
		["alternative", declarationLine + 1],
	]);
	checkArguments(result);
	expect(result.functions[0].documentation?.parameters).toEqual([
		{ name: "$2", description: "second" },
		{ name: "$1", description: "first" },
		{ name: "$@", description: "tail" },
		{ name: "$one", description: "option one" },
		{ name: "$two", description: "option two" },
	]);
	expect(
		refreshFunctionSnapshot({ projectRoot: root, documents: [] }).functions,
	).toEqual(result.functions);
}

function checkArguments(
	result: Pick<ReturnType<typeof refreshFunctionSnapshot>, "functions">,
) {
	expect(result.functions[0]).toMatchObject({
		name: "greet",
		file: "sample.zsh",
		line: 6,
		args: [
			{
				position: 1,
				name: "first",
				annotation: { optional: false },
				isNamed: false,
			},
			{
				position: 2,
				name: "second",
				annotation: { optional: true },
				isNamed: false,
			},
			{
				position: Number.MAX_SAFE_INTEGER,
				name: "@",
				annotation: { optional: false },
				isNamed: false,
			},
			{
				position: -1,
				name: "two",
				annotation: { optional: true },
				isNamed: true,
			},
			{
				position: -1,
				name: "one",
				annotation: { optional: false },
				isNamed: true,
			},
		],
	});
}
