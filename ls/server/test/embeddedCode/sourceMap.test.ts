import { describe, expect, test } from "vitest";
import { codeRange } from "../../src/embeddedCode/codeRange";
import { codeRanges } from "../../src/embeddedCode/codeRanges";
import { decodeLiteral } from "../../src/embeddedCode/literal";
import { literalValue } from "../../src/embeddedCode/literalValue";
import { createSourceMap } from "../../src/embeddedCode/sourceMap";
import { textLineStarts } from "../../src/embeddedCode/textLineStarts";
import { textPosition } from "../../src/embeddedCode/textPosition";
import { numberRange } from "../../src/util/numberRange";
import { hydrateFile } from "../../src/zshHydrator/fileHydration";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";

describe("createCodeSourceMap", () => {
	describe("内側のコードを元の位置へ対応付ける場合", () => {
		test("複数段の引用を平坦なmapへ合成する", checkComposition);
	});
});

describe("textPosition", () => {
	describe("改行方式とUTF-16の位置を対応付ける場合", () => {
		test("CRLF・単独CR・絵文字の行位置をUTF-16で求める", checkNewline);
	});
});

describe("codeRanges", () => {
	describe("引用部分を物理的な範囲へ分ける場合", () => {
		test(
			"引用の接続部分を色分けの範囲へ含めず、上限で断片数を抑える",
			checkRanges,
		);
	});
});

type Layer = {
	readonly file: ReturnType<typeof hydrateFile>;
	readonly source: ReturnType<typeof createSourceMap> | undefined;
};
function checkComposition() {
	const physical = nestedSource();

	const { source, file } = composeLayers(physical);

	if (!source) {
		throw new Error("source map expected");
	}

	const command = findAll({ root: file.syntax.ast, kind: "simpleCommand" })[0];
	const range = codeRange(source, command.range);

	expect(physical.slice(range.start.offset, range.end.offset)).toBe(
		"missing-command",
	);
	expect(range.start.line).toBe(1);
	expect(source.spans).toHaveLength("missing-command".length);
}

function checkNewline() {
	const text = "😀\r\nx\ry\nz";
	const starts = textLineStarts(text);

	const secondLine = "😀\r\n".length;
	const thirdLine = secondLine + "x\r".length;
	const fourthLine = thirdLine + "y\n".length;
	expect(starts).toEqual([0, secondLine, thirdLine, fourthLine]);
	expect(textPosition(starts, secondLine)).toEqual({
		offset: 4,
		line: 1,
		character: 0,
	});
	expect(textPosition(starts, text.length)).toEqual({
		offset: 9,
		line: 3,
		character: 1,
	});
}

function checkRanges() {
	const content = "run code='gr'e'et'";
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
	const range = {
		start: { offset: 0, line: 0, character: 0 },
		end: { offset: 5, line: 0, character: 5 },
	};
	const ranges = codeRanges({ source, range });

	expect(
		ranges.map((range) => content.slice(range.start.offset, range.end.offset)),
	).toEqual(["gr", "e", "et"]);
	expect(codeRanges({ source, range, maxRanges: 2 })).toHaveLength(2);
	expect(codeRanges({ source, range, maxRanges: 0 })).toEqual([]);
}

function nestedSource() {
	const quote = (value: string) => "'" + value.split("'").join("'\\''") + "'";
	const text = numberRange({ start: 0, end: 4 }).reduce(
		(text) => "run code=" + quote(text),
		"missing-command",
	);
	const physical = "print 😀;\r\n" + text + "\r\n";

	return physical;
}

function composeLayers(physical: string) {
	const initial: Layer = {
		file: hydrateFile({
			sourceFile: "x",
			file: "x",
			content: physical,
		}),
		source: undefined,
	};
	const { file, source } = numberRange({ start: 0, end: 4 }).reduce<Layer>(
		(previous) => {
			const call = findAll({
				root: previous.file.syntax.ast,
				kind: "simpleCommand",
			}).find((command) => command.invocation.commandName?.word.raw === "run");

			if (!call) {
				throw new Error("run expected");
			}

			const word = call.invocation.arguments[0];
			const decoded = decodeLiteral(word);

			if (!decoded) {
				throw new Error("literal expected");
			}

			const value = literalValue(decoded, "code=".length);

			return {
				source: createSourceMap({
					word,
					literal: value,
					parent: previous.source,
				}),
				file: hydrateFile({
					sourceFile: "x",
					file: "x",
					content: value.text,
				}),
			};
		},
		initial,
	);

	return { source, file };
}
