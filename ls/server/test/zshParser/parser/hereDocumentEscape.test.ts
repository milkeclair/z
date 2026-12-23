import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { Lexer } from "../../../src/zshParser/lexer";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		test("エスケープされたバックスラッシュを本文へ残す", checkEscape);
		test("終端語の変数名を展開せず保持する", checkVariable);
		test("終端語の変数展開構文では引用だけを解除する", checkParameter);
	});
});

function checkEscape() {
	const header = "EOF";
	const input = "\\\\\nEOF\n";
	const raw = "\\\\\n";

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

function checkVariable() {
	const header = "$" + "{x}";
	const delimiter = "$" + "{x}";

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

function checkParameter() {
	const header = "$" + '{x:-"E"}';
	const delimiter = "$" + "{x:-E}";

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
