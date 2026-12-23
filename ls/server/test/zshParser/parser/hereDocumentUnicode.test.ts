import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { Lexer } from "../../../src/zshParser/lexer";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		test("ANSI引用のUTF-8バイトを復号する", checkUnicode);
		test("ANSI引用のBOMを保持する", checkBom);
		test("ANSI引用の通常文字列を読む", checkOrdinary);
	});
});

function checkUnicode() {
	const header = "$'\\xc3\\xa9'";
	const delimiter = "é";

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

function checkBom() {
	const header = "$'\\xef\\xbb\\xbfEOF'";
	const delimiter = "\ufeffEOF";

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

function checkOrdinary() {
	const header = "$'EOF'";
	const delimiter = "EOF";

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
