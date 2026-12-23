import { describe, expect, test } from "vitest";
import { collectFileFacts } from "../../src/diagnostics/facts";
import { createZshFileHydration } from "../../src/zshHydrator/fileHydration";

describe("collectFileFacts", () => {
	describe("引数の使用状況を調べる場合", () => {
		nestedCases();
		allPositionsCases();
		complexCases();
	});
});

function nestedCases() {
	test("入れ子の関数の位置パラメータを外側へ数えない", () => {
		const body = 'nested() { print "$1" }';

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

	test("全位置引数を転送する場合は未使用の判定を保留する", () => {
		const body = 'print "$@"';

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\n# $2: other\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});
}

function allPositionsCases() {
	test("全位置引数を結合する場合は未使用の判定を保留する", () => {
		const body = 'print "$*"';

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\n# $2: other\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});

	test("条件式内の位置パラメータは判定を保留する", () => {
		const body = '[[ "$1" = x ]]';

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\n# $2: other\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});
}

function complexCases() {
	test("複雑なパラメータ展開は判定を保留する", () => {
		const body = 'print "$' + '{1:-default}"';

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\n# $2: other\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});

	test("展開するヒアドキュメント内の参照は判定を保留する", () => {
		const body = "print <<END\n$1\nEND\n";

		const file = createZshFileHydration({
			sourceFile: "arguments.zsh",
			file: "arguments.zsh",
			content: "# $1: value\n# $2: other\ngreet() { " + body + " }\n",
		});
		const facts = collectFileFacts(file);

		expect(
			facts.base.filter((item) => item.code === "unused-argument"),
		).toEqual([]);
	});
}
