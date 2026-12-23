import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { Lexer } from "../../../src/zshParser/lexer";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

const NESTING_DEPTH = 2000;

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		missingCases();
		continuationCases();
		test("継続で連結された終端語を認識する", checkJoined);
	});
});

function missingCases() {
	test("終端語の前に空白とコメントだけがある場合を診断する", () => {
		const header = " # note";

		const parsed = parse("cat <<" + header + "\nprint after\n");

		expect(
			parsed.diagnostics.some((item) => item.kind === "unexpectedToken"),
		).toBe(true);
		expect(parsed.ast.comments).toHaveLength(1);
		expect(findAll({ root: parsed.ast, kind: "hereDocument" })).toEqual([]);
		expect(parsed.ast.body.items).toHaveLength(2);
	});

	test("空白のないハッシュを終端語として保持する", () => {
		const header = "#EOF";

		const parsed = parse("cat <<" + header + "\nprint after\n");

		expect(
			parsed.diagnostics.some((item) => item.kind === "unexpectedToken"),
		).toBe(true);
		expect(parsed.ast.comments).toHaveLength(1);
		expect(findAll({ root: parsed.ast, kind: "hereDocument" })).toEqual([]);
		expect(parsed.ast.body.items).toHaveLength(2);
	});

	test("行継続の後にコメントだけがある場合を診断する", () => {
		const header = "\\\n # note";

		const parsed = parse("cat <<" + header + "\nprint after\n");

		expect(
			parsed.diagnostics.some((item) => item.kind === "unexpectedToken"),
		).toBe(true);
		expect(parsed.ast.comments).toHaveLength(1);
		expect(findAll({ root: parsed.ast, kind: "hereDocument" })).toEqual([]);
		expect(parsed.ast.body.items).toHaveLength(2);
	});
}

function continuationCases() {
	test("終端語の継続行は本文を引用扱いにしない", () => {
		const source = "cat <<EO\\\nF\n$value\nEOF\n";
		const parsed = parse(source);

		expect(Lexer.tokenize(source).diagnostics).toEqual([]);
		expect(
			findAll({ root: parsed.ast, kind: "hereDocument" })[0],
		).toMatchObject({
			marker: { delimiter: "EOF", quoted: false },
		});
	});

	test("<<-は継続で連結した行の途中のタブを保持して終端を照合する", () => {
		const source = "cat <<-EOF\nEO\\\n\tF\nEOF\nprint after\n";
		const parsed = parse(source);

		expect(Lexer.tokenize(source).diagnostics).toEqual([]);
		expect(findAll({ root: parsed.ast, kind: "hereDocument" })[0]?.raw).toBe(
			"EO\\\n\tF\n",
		);
		expect(parsed.ast.body.items).toHaveLength(2);
	});

	test("深い未完成の終端語でもヒアドキュメント検出を再帰させない", () => {
		const delimiter =
			"$(cat <<".repeat(NESTING_DEPTH) + "EOF" + ")".repeat(NESTING_DEPTH);
		const source = "cat <<" + delimiter + "\n";
		const lexed = Lexer.tokenize(source);

		expect(lexed.tokens.map((token) => token.value).join("")).toBe(source);
		expect(lexed.diagnostics.map((item) => item.kind)).toEqual([
			"unclosedHereDocument",
		]);
	});
}

function checkJoined() {
	const header = "EOF";
	const input = "EO\\\nF\n";
	const raw = "";

	for (const nested of [false, true]) {
		const command = "cat <<" + header + "\n" + input;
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
		const commandNode = itemCommand(parsed.ast.body.items[0]);

		if (nested) {
			expect(
				commandNode.invocation.arguments[0].parts.find(
					(part) => part.kind === "commandSubstitution",
				),
			).toMatchObject({
				kind: "commandSubstitution",
				body: {
					items: [
						{
							sublist: {
								first: {
									first: {
										invocation: { redirects: [{ hereDocument: { raw } }] },
									},
								},
							},
						},
					],
				},
			});
		} else {
			expect(commandNode.invocation.redirects[0].hereDocument?.raw).toBe(raw);
		}
	}
}
