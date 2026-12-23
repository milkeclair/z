import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { itemCommand } from "./itemCommand";
import { partsRaw } from "./wordFixture";

describe("Parser.parse", () => {
	describe("単語を解析する場合", () => {
		test("エスケープされたドル記号を変数参照にしない", checkEscaped);
		test("空白エスケープ後の変数参照を読む", checkWhitespace);
		test("二重引用符のエスケープ後も変数を読む", checkDoubleQuote);
		test("バックスラッシュのエスケープ後も変数を読む", checkBackslash);
	});
});

function checkEscaped() {
	const word = String.raw`"a\$literal $real"`;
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

function checkWhitespace() {
	const word = String.raw`a\ b$var`;
	const names = ["var"];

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

function checkDoubleQuote() {
	const word = String.raw`"a\"$real"`;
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

function checkBackslash() {
	const word = String.raw`"\\$real"`;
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
