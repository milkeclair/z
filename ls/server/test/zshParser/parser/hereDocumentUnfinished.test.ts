import { describe, expect, test } from "vitest";
import { Lexer } from "../../../src/zshParser/lexer";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		test("未終端でも本文とlexer診断を保持する", checkUnfinished);
	});
});

function checkUnfinished() {
	const lexed = Lexer.tokenize("cat <<EOF\nbody\n");

	expect(lexed.diagnostics.map((item) => item.kind)).toEqual([
		"unclosedHereDocument",
	]);
	const result = parse("cat <<EOF\nbody\n");

	expect(
		itemCommand(result.ast.body.items[0]).invocation.redirects[0].hereDocument,
	).toMatchObject({ raw: "body\n", close: null });
}
