import { describe, expect, test } from "vitest";
import { mapAst } from "../../../src/zshParser/ast/traversal/map";
import { Lexer } from "../../../src/zshParser/lexer";
import { Parser } from "../../../src/zshParser/parser";
import { astContractViolations } from "./astContractViolations";

describe("astContractViolations", () => {
	describe("構文木の契約を検証する場合", () => {
		contractsCases();
		rangeCases();
	});
});

function contractsCases() {
	test("既知のraw破損とword parts欠落を検出する", () => {
		const source = "echo value";
		const parsed = Parser.parse(Lexer.tokenize(source).tokens);
		const rawBroken = mapAst({
			file: parsed.ast,
			transform: (node) =>
				node.kind === "word" ? { ...node, raw: node.raw + "broken" } : node,
		});

		expect(
			astContractViolations({ ast: rawBroken, tokens: parsed.tokens, source }),
		).toContain("rawRange:word");
		const partsBroken = mapAst({
			file: parsed.ast,
			transform: (node) =>
				node.kind === "word" ? { ...node, parts: [] } : node,
		});

		expect(
			astContractViolations({
				ast: partsBroken,
				tokens: parsed.tokens,
				source,
			}),
		).toContain("wordParts");
	});
}

function rangeCases() {
	test("既知の座標・token欠落を検出する", () => {
		const source = "echo value\r\n";
		const parsed = Parser.parse(Lexer.tokenize(source).tokens);
		const broken = {
			...parsed.ast,
			range: {
				...parsed.ast.range,
				end: { offset: source.length + 1, line: 1, character: 0 },
			},
		};

		expect(
			astContractViolations({ ast: broken, tokens: parsed.tokens, source }),
		).toContain("nodeRange:file");
		expect(
			astContractViolations({
				ast: parsed.ast,
				tokens: parsed.tokens.slice(1),
				source,
			}),
		).toContain("tokenCoverage");
		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toEqual([]);
	});

	test("既知のunsupported構文のunknownも検出する", () => {
		const source = "}";
		const parsed = Parser.parse(Lexer.tokenize(source).tokens);

		expect(
			astContractViolations({ ast: parsed.ast, tokens: parsed.tokens, source }),
		).toContain("unknown");
	});
}
