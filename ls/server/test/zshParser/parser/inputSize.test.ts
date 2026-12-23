import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

const SUBSTITUTION_DEPTH = 100;

const CLAUSE_COUNT = 5000;

const NESTING_LIMIT = 64;

const ARGUMENT_COUNT = 10000;

const INPUT_SIZE = 1000;

describe("Parser.parse", () => {
	describe("長い入力を解析する場合", inputSizeCases);
});

function inputSizeCases() {
	test("置換の処理上限が外側へ伝わり、後続をUnknownとして保持する", () => {
		const expression =
			"echo $(".repeat(SUBSTITUTION_DEPTH) +
			"true" +
			")".repeat(SUBSTITUTION_DEPTH);
		const result = parse(expression + "\necho after\n" + expression);

		expect(result.diagnostics.map((item) => item.kind)).toEqual([
			"nestingLimitExceeded",
		]);
		expect(result.ast.body.items.at(-1)?.sublist.kind).toBe("unknown");
	});

	test("alwaysの連鎖にも入れ子上限を適用する", () => {
		const source = "{ : }" + " always { : }".repeat(CLAUSE_COUNT);
		const result = parse(source);

		expect(result.diagnostics.map((item) => item.kind)).toEqual([
			"nestingLimitExceeded",
		]);
		expect(result.ast.source.eof.range.end.offset).toBe(source.length);
	});

	test("既定の入れ子上限より下では全体を解析し、上限で一件の診断へ切り替える", () => {
		expect(
			parse(
				"{ ".repeat(NESTING_LIMIT - 1) +
					"true" +
					"; }".repeat(NESTING_LIMIT - 1),
			).diagnostics,
		).toEqual([]);
		expect(
			parse(
				"{ ".repeat(NESTING_LIMIT) + "true" + "; }".repeat(NESTING_LIMIT),
			).diagnostics.map((item) => item.kind),
		).toEqual(["nestingLimitExceeded"]);
	});

	test("1万引数のcommandを解析する", () => {
		const result = parse(
			"echo " + Array.from({ length: 10000 }, () => "arg").join(" "),
		);

		expect(result.diagnostics).toEqual([]);
		expect(
			itemCommand(result.ast.body.items[0]).invocation.arguments,
		).toHaveLength(ARGUMENT_COUNT);
	});

	test("過度な文法の入れ子を処理上限診断と部分ASTへ変換する", () => {
		const source =
			"{ ".repeat(INPUT_SIZE) + "echo ok" + "; }".repeat(INPUT_SIZE);
		const result = parse(source);

		expect(result.diagnostics.map((item) => item.kind)).toEqual([
			"nestingLimitExceeded",
		]);
		expect(result.ast.source.eof.range.end.offset).toBe(source.length);
	});

	test("長い論理式とpipelineを水平方向の再帰なしで解析する", () => {
		for (const operator of [" && ", " | "]) {
			const result = parse(
				Array.from({ length: 5000 }, () => "true").join(operator),
			);

			expect(result.diagnostics).toEqual([]);
			expect(result.ast.body.items).toHaveLength(1);
		}
	});

	test("コメント付き1000関数を再走査の再帰なしで解析する", () => {
		const source = Array.from(
			{ length: 1000 },
			(_, index) => "# docs\nf" + index + "() { print ok }\n",
		).join("");
		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(INPUT_SIZE);
		expect(result.ast.comments).toHaveLength(INPUT_SIZE);
	});

	test("3000行の入力をスタック上限に達せず解析する", () => {
		const count = 3000;

		const source = "echo ok\n".repeat(count);
		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(count);
		expect(result.ast.source.eof.range.start.offset).toBe(source.length);
		expect(
			itemCommand(result.ast.body.items[count - 1]).invocation.arguments[0].raw,
		).toBe("ok");
	}, 20000);

	test("10000行の入力をスタック上限に達せず解析する", () => {
		const count = 10000;

		const source = "echo ok\n".repeat(count);
		const result = parse(source);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(count);
		expect(result.ast.source.eof.range.start.offset).toBe(source.length);
		expect(
			itemCommand(result.ast.body.items[count - 1]).invocation.arguments[0].raw,
		).toBe("ok");
	}, 20000);

	test("長い単語をスタック上限に達せず解析する", () => {
		const word = "x".repeat(20000);
		const result = parse(`echo ${word}\n`);

		expect(result.diagnostics).toEqual([]);
		expect(
			itemCommand(result.ast.body.items[0]).invocation.arguments[0].raw,
		).toBe(word);
	});
}
