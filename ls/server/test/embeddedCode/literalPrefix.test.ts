import { describe, expect, test } from "vitest";
import { codeRange } from "../../src/embeddedCode/codeRange";
import { decodeLiteral } from "../../src/embeddedCode/literal";
import { literalValue } from "../../src/embeddedCode/literalValue";
import { createSourceMap } from "../../src/embeddedCode/sourceMap";
import { hydrateFile } from "../../src/zshHydrator/fileHydration";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";

function word(argument: string, prefix = "run ") {
	const content = prefix + argument + "\n";
	const file = hydrateFile({
		sourceFile: "literal.zsh",
		file: "literal.zsh",
		content,
	});

	return {
		content,
		word: findAll({ root: file.syntax.ast, kind: "simpleCommand" })[0]
			.invocation.arguments[0],
	};
}

describe("decodeLiteral", () => {
	describe("静的な引用を取り除く場合", () => {
		test("名前付きprefixを除去しても元のspanを保持する", checkPrefix);
		test("ANSI escapeと複数行を元の文字列位置へ戻す", checkEscape);
	});
});

function checkPrefix() {
	const input = word("code='missing'");
	const decoded = decodeLiteral(input.word);

	expect(decoded).not.toBeNull();

	if (!decoded) {
		return;
	}

	const source = literalValue(decoded, "code=".length);
	const range = codeRange(
		createSourceMap({ word: input.word, literal: source }),
		{
			start: { offset: 0, line: 0, character: 0 },
			end: { offset: 7, line: 0, character: 7 },
		},
	);

	expect(input.content.slice(range.start.offset, range.end.offset)).toBe(
		"missing",
	);
	expect(range.start.character).toBe(10);
}

function checkEscape() {
	const input = word(String.raw`$'print ok\n\x6dissing'`, "  run ");
	const decoded = decodeLiteral(input.word);

	if (!decoded) {
		throw new Error("static literal expected");
	}

	const start = decoded.text.indexOf("missing");
	const range = codeRange(
		createSourceMap({ word: input.word, literal: decoded }),
		{
			start: { offset: start, line: 1, character: 0 },
			end: { offset: start + "missing".length, line: 1, character: 7 },
		},
	);

	expect(input.content.slice(range.start.offset, range.end.offset)).toBe(
		String.raw`\x6dissing`,
	);
	expect(range.start.line).toBe(0);
}
