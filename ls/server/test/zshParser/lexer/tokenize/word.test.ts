import { describe, expect, test } from "vitest";
import { TestSourceFile } from "./helper";
import { tokenSummaries } from "./tokenSummaries";

describe("Lexer.tokenize", () => {
	describe("単語を読み取る場合", () => {
		test("引用されていないwordを水平空白で区切る", checkUnquoted);
		test("word内のハッシュはcommentにしない", checkHash);
	});
});

function checkUnquoted() {
	expect(tokenSummaries("echo foo")).toEqual([
		{
			kind: "word",
			value: "echo",
			range: {
				start: { offset: 0, line: 0, character: 0 },
				end: { offset: 4, line: 0, character: 4 },
			},
			metadata: { quoted: false, quoteKind: "none", operatorKind: null },
			sourceFile: TestSourceFile,
		},
		{
			kind: "whitespace",
			value: " ",
			range: {
				start: { offset: 4, line: 0, character: 4 },
				end: { offset: 5, line: 0, character: 5 },
			},
			metadata: { quoted: false, quoteKind: "none", operatorKind: null },
			sourceFile: TestSourceFile,
		},
		{
			kind: "word",
			value: "foo",
			range: {
				start: { offset: 5, line: 0, character: 5 },
				end: { offset: 8, line: 0, character: 8 },
			},
			metadata: { quoted: false, quoteKind: "none", operatorKind: null },
			sourceFile: TestSourceFile,
		},
		{
			kind: "eof",
			value: "",
			range: {
				start: { offset: 8, line: 0, character: 8 },
				end: { offset: 8, line: 0, character: 8 },
			},
			metadata: { quoted: false, quoteKind: "none", operatorKind: null },
			sourceFile: TestSourceFile,
		},
	]);
}

function checkHash() {
	expect(tokenSummaries("foo#bar")).toEqual([
		{
			kind: "word",
			value: "foo#bar",
			range: {
				start: { offset: 0, line: 0, character: 0 },
				end: { offset: 7, line: 0, character: 7 },
			},
			metadata: { quoted: false, quoteKind: "none", operatorKind: null },
			sourceFile: TestSourceFile,
		},
		{
			kind: "eof",
			value: "",
			range: {
				start: { offset: 7, line: 0, character: 7 },
				end: { offset: 7, line: 0, character: 7 },
			},
			metadata: { quoted: false, quoteKind: "none", operatorKind: null },
			sourceFile: TestSourceFile,
		},
	]);
}
