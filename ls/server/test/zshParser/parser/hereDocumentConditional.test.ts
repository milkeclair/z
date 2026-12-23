import { describe, expect, test } from "vitest";
import { createQueryContext } from "../../../src/zshParser/ast/traversal/createQueryContext";
import { locate } from "../../../src/zshParser/ast/traversal/query";
import { Lexer } from "../../../src/zshParser/lexer";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		conditionalCases();
		commandCases();
		literalCases();
	});
});

function conditionalCases() {
	test("条件式の後の本文まで範囲と位置検索を保つ", () => {
		const header = "[[ -n x ]]";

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

	test("repeatの後の本文まで範囲と位置検索を保つ", () => {
		const header = "repeat 2 print x";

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

function commandCases() {
	test("置換内のhere-documentの括弧を置換の終端にしない", () => {
		const result = parse('echo "$(cat <<EOF\n) literal\nEOF\n)"');

		expect(result.diagnostics).toEqual([]);
		const argument = itemCommand(result.ast.body.items[0]).invocation
			.arguments[0];

		expect(argument.raw).toBe('"$(cat <<EOF\n) literal\nEOF\n)"');
		expect(
			argument.parts.find((part) => part.kind === "commandSubstitution"),
		).toMatchObject({
			body: {
				items: [
					{
						sublist: {
							first: {
								first: {
									invocation: {
										redirects: [{ hereDocument: { raw: ") literal\n" } }],
									},
								},
							},
						},
					},
				],
			},
		});
	});

	test("算術式のshiftをhere-documentとして扱わない", () => {
		const source = 'for ((i=1<<2; i<8; i++)); do\nprint "$i"\ndone\n';

		expect(Lexer.tokenize(source).diagnostics).toEqual([]);
		expect(parse(source).diagnostics).toEqual([]);
	});
}

function literalCases() {
	test("本文のcommandやcommentを実行構文として解析しない", () => {
		const source = "cat <<'EOF'\nif ) # literal $value\nEOF\necho after\n";
		const lexed = Lexer.tokenize(source);
		const result = parse(source);

		expect(lexed.diagnostics).toEqual([]);
		expect(lexed.tokens.map((token) => token.value).join("")).toBe(source);
		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(2);
		expect(result.ast.comments).toEqual([]);
		expect(
			itemCommand(result.ast.body.items[0]).invocation.redirects[0],
		).toMatchObject({
			operator: "<<",
			hereDocument: {
				kind: "hereDocument",
				marker: { delimiter: "EOF", quoted: true, stripTabs: false },
				raw: "if ) # literal $value\n",
				close: { start: { line: 2 } },
			},
		});
	});

	test("同じ行の複数here-documentを出現順に対応させる", () => {
		const result = parse("cat <<A <<-B\none\nA\n\ttwo\n\tB\n");
		const redirects = itemCommand(result.ast.body.items[0]).invocation
			.redirects;

		expect(result.diagnostics).toEqual([]);
		expect(redirects.map((node) => node.hereDocument?.raw)).toEqual([
			"one\n",
			"\ttwo\n",
		]);
		expect(redirects[1].hereDocument?.marker.stripTabs).toBe(true);
	});
}
