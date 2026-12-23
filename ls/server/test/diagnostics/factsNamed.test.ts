import { describe, expect, test } from "vitest";
import { collectFileFacts } from "../../src/diagnostics/facts";
import { createZshFileHydration } from "../../src/zshHydrator/fileHydration";

describe("collectFileFacts", () => {
	describe("引数の使用状況を調べる場合", () => {
		test("名前付き引数は実際の参照と取得コマンドで使用を判断する", checkNamed);
	});
});

function checkNamed() {
	for (const body of [
		'print "$option"',
		'z.arg.named option "$@"',
		'print "$args[option]"',
		'print "$' + '{args[option]}"',
	]) {
		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $option: value\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	}

	const file = createZshFileHydration({
		sourceFile: "arguments.zsh",
		file: "arguments.zsh",
		content: "# $option: value\ngreet() { print option }\n",
	});
	const facts = collectFileFacts(file);

	expect(
		facts.base.filter((item) => item.code === "unused-argument"),
	).toHaveLength(1);
}
