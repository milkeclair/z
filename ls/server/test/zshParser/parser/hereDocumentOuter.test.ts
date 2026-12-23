import { describe, expect, test } from "vitest";
import { createQueryContext } from "../../../src/zshParser/ast/traversal/createQueryContext";
import { locate } from "../../../src/zshParser/ast/traversal/query";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		outerCases();
		functionsCases();
		subshellCases();
	});
});

function outerCases() {
	test("外側のheredocは置換内の改行で始めない", () => {
		const source = "cat <<EOF $(printf x\n)\nbody\nEOF\n";
		const parsed = parse(source);

		expect(parsed.diagnostics).toEqual([]);
		expect(
			itemCommand(parsed.ast.body.items[0]).invocation.arguments[0].raw,
		).toBe("$(printf x\n)");
		expect(
			itemCommand(parsed.ast.body.items[0]).invocation.redirects[0].hereDocument
				?.raw,
		).toBe("body\n");
		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toEqual([]);
	});

	test("条件の置換内のheredocが外側の字句状態を変えない", () => {
		const source =
			"[[ $(cat <<EOF\n(( literal\nEOF\n) == x ]]\necho ok # trailing\n";
		const parsed = parse(source);

		expect(parsed.diagnostics).toEqual([]);
		expect(parsed.ast.comments.map((node) => node.text)).toEqual([
			"# trailing",
		]);
		expect(
			itemCommand(parsed.ast.body.items[1]).invocation.arguments.map(
				(word) => word.raw,
			),
		).toEqual(["ok"]);
	});
}

function functionsCases() {
	test("関数定義の後の本文まで範囲と位置検索を保つ", () => {
		const header = "helper() { : }";

		const source = header + " <<EOF\nbody\nEOF\n";
		const parsed = parse(source);

		expect(parsed.diagnostics).toEqual([]);
		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toEqual([]);
		expect(
			locate(createQueryContext(parsed.ast), source.indexOf("body") + 1),
		).toMatchObject({
			kind: "syntax",
			node: { kind: "hereDocument", raw: "body\n" },
		});
	});

	test("グループの後の本文まで範囲と位置検索を保つ", () => {
		const header = "{ : }";

		const source = header + " <<EOF\nbody\nEOF\n";
		const parsed = parse(source);

		expect(parsed.diagnostics).toEqual([]);
		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toEqual([]);
		expect(
			locate(createQueryContext(parsed.ast), source.indexOf("body") + 1),
		).toMatchObject({
			kind: "syntax",
			node: { kind: "hereDocument", raw: "body\n" },
		});
	});
}

function subshellCases() {
	test("サブシェルの後の本文まで範囲と位置検索を保つ", () => {
		const header = "( : )";

		const source = header + " <<EOF\nbody\nEOF\n";
		const parsed = parse(source);

		expect(parsed.diagnostics).toEqual([]);
		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toEqual([]);
		expect(
			locate(createQueryContext(parsed.ast), source.indexOf("body") + 1),
		).toMatchObject({
			kind: "syntax",
			node: { kind: "hereDocument", raw: "body\n" },
		});
	});

	test("ifの後の本文まで範囲と位置検索を保つ", () => {
		const header = "if true; then :; fi";

		const source = header + " <<EOF\nbody\nEOF\n";
		const parsed = parse(source);

		expect(parsed.diagnostics).toEqual([]);
		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toEqual([]);
		expect(
			locate(createQueryContext(parsed.ast), source.indexOf("body") + 1),
		).toMatchObject({
			kind: "syntax",
			node: { kind: "hereDocument", raw: "body\n" },
		});
	});
}
