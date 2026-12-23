import { describe, expect, test } from "vitest";
import { collectFileFacts } from "../../src/diagnostics/facts";
import { createZshFileHydration } from "../../src/zshHydrator/fileHydration";

describe("collectFileFacts", () => {
	describe("引数の使用状況を調べる場合", () => {
		positionalCases();
		localVariableCases();
		test("コメント内の位置パラメータを使用に数えない", checkComment);
	});
});

function positionalCases() {
	test("位置パラメータの直接使用を数える", () => {
		const body = 'print "$1"';

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});

	test("波括弧付きの位置パラメータ使用を数える", () => {
		const body = 'print "$' + '{1}"';

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});
}

function localVariableCases() {
	test("ローカル変数へ渡した位置パラメータ使用を数える", () => {
		const body = 'local value="$1"; print "$value"';

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});

	test("単引用内の位置パラメータを使用に数えない", () => {
		const body = "print '$1'";

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toMatchObject([
			{
				range: {
					start: { line: 0, character: 2 },
					end: { line: 0, character: 4 },
				},
			},
		]);
	});
}

function checkComment() {
	const body = "# $1\n:";

	const file = createZshFileHydration({
		sourceFile: "arguments.zsh",
		file: "arguments.zsh",
		content: "# $1: value\ngreet() { " + body + " }\n",
	});
	const facts = collectFileFacts(file);

	expect(
		facts.base.filter((item) => item.code === "unused-argument"),
	).toMatchObject([
		{
			range: {
				start: { line: 0, character: 2 },
				end: { line: 0, character: 4 },
			},
		},
	]);
}
