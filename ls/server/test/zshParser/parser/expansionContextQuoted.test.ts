import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("入れ子の展開を解析する場合", () => {
		test("引用中の閉じ括弧を置換の終端にしない", checkQuoted);
		test("caseのパターン終端を置換の終端にしない", checkPattern);
	});
});

function checkQuoted() {
	const source = "echo \"$(printf '%s' ')')\"";

	const result = parse(source);

	expect(result.diagnostics).toEqual([]);
	const command = itemCommand(result.ast.body.items[0]);

	expect(command.invocation.arguments).toHaveLength(1);
	const argument = command.invocation.arguments[0];

	expect(argument.raw).toBe(source.slice("echo ".length));
	const raw = argument.raw.startsWith('"')
		? argument.raw.slice(1, -1)
		: argument.raw;

	expect(argument.parts).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ kind: "commandSubstitution", raw }),
		]),
	);
}

function checkPattern() {
	const source = "echo $(case x in x) print ok;; esac)";

	const result = parse(source);

	expect(result.diagnostics).toEqual([]);
	const command = itemCommand(result.ast.body.items[0]);

	expect(command.invocation.arguments).toHaveLength(1);
	const argument = command.invocation.arguments[0];

	expect(argument.raw).toBe(source.slice("echo ".length));
	const raw = argument.raw.startsWith('"')
		? argument.raw.slice(1, -1)
		: argument.raw;

	expect(argument.parts).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ kind: "commandSubstitution", raw }),
		]),
	);
}
