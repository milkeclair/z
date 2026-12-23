import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("長い入力を解析する場合", () => {
		test("長い単語をスタック上限に達せず解析する", checkWord);
	});
});

function checkWord() {
	const word = "x".repeat(20000);
	const result = parse(`echo ${word}\n`);

	expect(result.diagnostics).toEqual([]);
	expect(
		itemCommand(result.ast.body.items[0]).invocation.arguments[0].raw,
	).toBe(word);
}
