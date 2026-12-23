import { describe, expect, test } from "vitest";
import { codeOffset } from "../../src/embeddedCode/codeOffset";
import { codeRange } from "../../src/embeddedCode/codeRange";
import { decodeLiteral } from "../../src/embeddedCode/literal";
import { literalValue } from "../../src/embeddedCode/literalValue";
import { createSourceMap } from "../../src/embeddedCode/sourceMap";
import { hydrateFile } from "../../src/zshHydrator/fileHydration";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";

describe("codeOffset", () => {
	describe("空の引用とエスケープ中の位置を区別する場合", () => {
		test("空の値・未完引用符とescape途中のカーソルを区別する", checkEmpty);
	});
});

function checkEmpty() {
	for (const raw of ["code=''", "code='"]) {
		const content = "run " + raw;
		const file = hydrateFile({
			sourceFile: "x",
			file: "x",
			content,
		});
		const word = findAll({ root: file.syntax.ast, kind: "simpleCommand" })[0]
			.invocation.arguments[0];
		const canBeUnterminated = true;
		const decoded = decodeLiteral(word, canBeUnterminated);

		if (!decoded) {
			throw new Error("literal required");
		}

		const source = createSourceMap({
			word,
			literal: literalValue(decoded, "code=".length),
		});
		const point = content.indexOf("'") + 1;

		expect(codeOffset(source, point)).toBe(0);
		expect(
			codeRange(source, {
				start: { offset: 0, line: 0, character: 0 },
				end: { offset: 0, line: 0, character: 0 },
			}).start.offset,
		).toBe(point);
	}

	checkEscapedOffset();
}

function checkEscapedOffset() {
	const content = "run code=$'\\x67reet'";
	const file = hydrateFile({
		sourceFile: "x",
		file: "x",
		content,
	});
	const word = findAll({ root: file.syntax.ast, kind: "simpleCommand" })[0]
		.invocation.arguments[0];
	const decoded = decodeLiteral(word);

	if (!decoded) {
		throw new Error("literal required");
	}

	const source = createSourceMap({
		word,
		literal: literalValue(decoded, "code=".length),
	});
	const start = content.indexOf("\\x67");

	expect(codeOffset(source, start)).toBe(0);
	expect(codeOffset(source, start + 2)).toBeNull();
	expect(codeOffset(source, start + String.raw`\x6d`.length)).toBe(1);
}
