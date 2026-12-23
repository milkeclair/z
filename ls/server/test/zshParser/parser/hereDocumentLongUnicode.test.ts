import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { Lexer } from "../../../src/zshParser/lexer";
import { astContractViolations } from "./astContractViolations";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("ヒアドキュメントを解析する場合", () => {
		test("ANSI引用の8桁Unicodeを復号する", checkLongUnicode);
		test("ANSI引用の未知のエスケープを文字として扱う", checkUnknown);
		test("ANSI引用のタブを復号する", checkTab);
	});
});

function checkLongUnicode() {
	const header = "$'E\\U0000004fF'";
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

function checkUnknown() {
	const header = "$'E\\qF'";
	const delimiter = "EqF";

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

function checkTab() {
	const header = "$'E\\tF'";
	const delimiter = "E\tF";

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
