import { describe, expect, test } from "vitest";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";
import { partsRaw } from "./wordFixture";

describe("Parser.parse", () => {
	describe("単語を解析する場合", () => {
		test("通常文字へのバックスラッシュの後も変数を読む", checkOrdinary);
		test("ANSI引用部分を除外して後続の変数を読む", checkAnsi);
	});
	describe("単語内の括弧を解析する場合", () => {
		reservedCases();
	});
	describe("配列内のコメントを解析する場合", () => {
		test("comment内の展開や引用符をwordの構造へ混ぜない", checkComment);
	});
});

function checkOrdinary() {
	const word = String.raw`"\q$real"`;
	const names = ["real"];

	const result = parse(`echo ${word}\n`);
	const argument = itemCommand(result.ast.body.items[0]).invocation
		.arguments[0];

	expect(result.diagnostics).toEqual([]);
	expect(argument.raw).toBe(word);
	expect(
		argument.parts.flatMap((part) =>
			part.kind === "variableReference" ? [part.name.value] : [],
		),
	).toEqual(names);
	expect(partsRaw(argument.parts)).toBe(word);
	expect(
		argument.parts
			.map((part) =>
				word.slice(
					part.range.start.offset - "echo ".length,
					part.range.end.offset - "echo ".length,
				),
			)
			.join(""),
	).toBe(word);
}

function checkAnsi() {
	const word = String.raw`$'it\'s $literal'"$real"`;
	const names = ["real"];

	const result = parse(`echo ${word}\n`);
	const argument = itemCommand(result.ast.body.items[0]).invocation
		.arguments[0];

	expect(result.diagnostics).toEqual([]);
	expect(argument.raw).toBe(word);
	expect(
		argument.parts.flatMap((part) =>
			part.kind === "variableReference" ? [part.name.value] : [],
		),
	).toEqual(names);
	expect(partsRaw(argument.parts)).toBe(word);
	expect(
		argument.parts
			.map((part) =>
				word.slice(
					part.range.start.offset - "echo ".length,
					part.range.end.offset - "echo ".length,
				),
			)
			.join(""),
	).toBe(word);
}

function reservedCases() {
	test("配列内の予約語をコマンドとして扱わない", () => {
		const source = "items=(case x in)";

		expect(parse(source).diagnostics).toEqual([]);
	});

	test("配列内コメントの閉じ括弧を無視する", () => {
		const source = "items=(one # ) comment\n two)";

		expect(parse(source).diagnostics).toEqual([]);
	});

	test("forの単語列にglob修飾子を保持する", () => {
		const source = 'for file in *(#qN); do print "$file"; done';

		expect(parse(source).diagnostics).toEqual([]);
	});

	test("条件式内のglobフラグを保持する", () => {
		const source = "[[ ABC == (#i)abc ]]";

		expect(parse(source).diagnostics).toEqual([]);
	});
}

function checkComment() {
	const source = "items=(one # '$fake\n $real)\n";
	const result = parse(source);

	expect(result.diagnostics).toEqual([]);
	expect(
		findAll({ root: result.ast, kind: "variableReference" }).map(
			(node) => node.name.value,
		),
	).toEqual(["real"]);
	expect(result.ast.comments.map((node) => node.text)).toEqual(["# '$fake"]);
}
