import { describe, expect, test } from "vitest";
import { Lexer } from "../../../src/zshParser/lexer";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		test("本文と継続で連結された終端語を閉じとして扱わない", checkBoundary);
		test("引用した終端語の本文では行継続を解除しない", checkQuoted);
	});
});

function checkBoundary() {
	const header = "EOF";
	const input = "x\\\nEOF\n) # literal\nEOF\n";
	const raw = "x\\\nEOF\n) # literal\n";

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

function checkQuoted() {
	const header = "'EOF'";
	const input = "x\\\nEOF\n";
	const raw = "x\\\n";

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
