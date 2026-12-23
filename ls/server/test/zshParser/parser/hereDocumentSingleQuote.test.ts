import { describe, expect, test } from "vitest";
import { createQueryContext } from "../../../src/zshParser/ast/traversal/createQueryContext";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { locate } from "../../../src/zshParser/ast/traversal/query";
import { Lexer } from "../../../src/zshParser/lexer";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		test("単引用内のタブを保持する", checkSingleQuote);
		stripTabsCases();
		test("関数本体コマンドの後の本文まで親の範囲に含める", checkBody);
		test("置換の内外で別々のheredocキューを保持する", checkNested);
	});
});

function checkSingleQuote() {
	const header = "'\tEOF'";
	const delimiter = "\tEOF";

	for (const nested of header.startsWith("$(") ? [false] : [false, true]) {
		const command = "cat <<" + header + "\n) # literal\n" + delimiter + "\n";
		const source =
			(nested ? 'print "$(' + command + ')"\n' : command) + "print after\n";
		const lexed = Lexer.tokenize(source);
		const parsed = parse(source);

		expect(lexed.diagnostics).toEqual([]);
		expect(parsed.diagnostics).toEqual([]);
		expect(
			astContractViolations({
				ast: parsed.ast,
				tokens: parsed.tokens,
				source,
			}),
		).toEqual([]);
		expect(parsed.ast.body.items).toHaveLength(2);
		const targets = findAll({ root: parsed.ast, kind: "redirect" }).map(
			(node) => node.target,
		);

		expect(targets).toHaveLength(1);
		expect(targets[0]?.parts).toEqual([
			{ kind: "stringLiteral", range: targets[0]?.range, value: header },
		]);
	}
}

function stripTabsCases() {
	test("<<-は終端語自体の先頭タブも除く", () => {
		const source = "cat <<-'\tEOF'\n\tbody\n\tEOF\nprint after\n";
		const lexed = Lexer.tokenize(source);
		const parsed = parse(source);

		expect(lexed.diagnostics).toEqual([]);
		expect(parsed.ast.body.items).toHaveLength(2);
		expect(
			itemCommand(parsed.ast.body.items[0]).invocation.redirects[0]
				.hereDocument,
		).toMatchObject({ marker: { delimiter: "EOF" }, raw: "\tbody\n" });
	});

	test("always節の後の本文まで親の範囲に含める", () => {
		const header = "{ : } always { : }";

		const source = header + " <<EOF\nbody\nEOF\n";
		const parsed = parse(source);

		expect(parsed.diagnostics).toEqual([]);
		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toEqual([]);
		expect(
			locate(createQueryContext(parsed.ast), source.indexOf("body")),
		).toMatchObject({
			kind: "syntax",
			node: { kind: "hereDocument", raw: "body\n" },
		});
	});
}

function checkBody() {
	const header = "helper() cat";

	const source = header + " <<EOF\nbody\nEOF\n";
	const parsed = parse(source);

	expect(parsed.diagnostics).toEqual([]);
	expect(
		astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
	).toEqual([]);
	expect(
		locate(createQueryContext(parsed.ast), source.indexOf("body")),
	).toMatchObject({
		kind: "syntax",
		node: { kind: "hereDocument", raw: "body\n" },
	});
}

function checkNested() {
	const source = "cat <<OUT $(cat <<IN\ninner\nIN\n)\nouter\nOUT\n";
	const parsed = parse(source);

	expect(parsed.diagnostics).toEqual([]);
	expect(
		astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
	).toEqual([]);
	const outer = itemCommand(parsed.ast.body.items[0]);

	expect(outer.invocation.redirects[0].hereDocument?.raw).toBe("outer\n");
	expect(outer.invocation.arguments[0].parts).toMatchObject([
		{
			kind: "commandSubstitution",
			body: {
				items: [
					{
						sublist: {
							first: {
								first: {
									invocation: {
										redirects: [{ hereDocument: { raw: "inner\n" } }],
									},
								},
							},
						},
					},
				],
			},
		},
	]);
}
